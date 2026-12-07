"""
PACKIQ AI - Multi-Source Data Ingestion Engine
Handles Excel and CSV uploads, schema detection, column mapping, data normalization,
conflict detection, and source-level provenance tracking.
"""
import os
import io
import pandas as pd
from datetime import datetime
from typing import Dict, Any, List
from sqlalchemy.orm import Session
from ..models import SourceDocument, Product, PackagingComponent, Supplier, DataQualityFinding, AuditLog

# Standard Packaging BOM Schema definition
STANDARD_SCHEMA = {
    "product_sku": ["sku", "product_code", "item_code", "mat_nr", "sku_id"],
    "product_name": ["name", "product_name", "description", "item_description"],
    "category": ["category", "segment", "product_group", "brand_category"],
    "component_name": ["component", "component_name", "part_name", "packaging_element", "bom_item"],
    "material_type": ["material", "material_type", "polymer", "resin", "substrate"],
    "weight_g": ["weight", "weight_g", "component_weight", "gross_weight_g", "net_weight_g"],
    "declared_pcr_percent": ["pcr", "pcr_pct", "pcr_percent", "recycled_content", "recycled_content_pct"],
    "supplier_code": ["supplier", "supplier_code", "vendor", "vendor_id", "supp_code"]
}

def analyze_uploaded_file(file_bytes: bytes, filename: str) -> Dict[str, Any]:
    """
    Parses uploaded CSV or Excel file, extracts structure, guesses column mappings,
    validates types, identifies duplicates and missing fields.
    """
    try:
        if filename.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(file_bytes))
        elif filename.endswith((".xlsx", ".xls")):
            df = pd.read_excel(io.BytesIO(file_bytes))
        else:
            return {"error": "Unsupported file format. Please upload CSV or Excel (.xlsx)."}
    except Exception as e:
        return {"error": f"Failed to parse file: {str(e)}"}

    total_rows = len(df)
    columns = list(df.columns)
    
    # Auto-detect column mapping
    mapping = {}
    for std_field, aliases in STANDARD_SCHEMA.items():
        matched = None
        for col in columns:
            clean_col = str(col).strip().lower().replace(" ", "_").replace("-", "_")
            if clean_col in aliases or any(alias in clean_col for alias in aliases):
                matched = col
                break
        mapping[std_field] = matched

    # Preview sample rows
    preview_rows = df.head(5).fillna("").to_dict(orient="records")

    # Detect validation warnings / errors
    validation_issues = []
    
    # Check required fields
    if not mapping.get("product_sku"):
        validation_issues.append({"severity": "Error", "message": "Missing Product SKU / Identifier column in file."})
    if not mapping.get("component_name"):
        validation_issues.append({"severity": "Warning", "message": "Missing Component Name column in file."})
    if not mapping.get("weight_g"):
        validation_issues.append({"severity": "Error", "message": "Missing Component Weight (g) column."})

    # Check for empty or invalid weights
    if mapping.get("weight_g") and mapping["weight_g"] in df.columns:
        invalid_weights = df[pd.to_numeric(df[mapping["weight_g"]], errors="coerce").isna()]
        if len(invalid_weights) > 0:
            validation_issues.append({
                "severity": "Warning",
                "message": f"{len(invalid_weights)} records have non-numeric or missing weight values."
            })

    # Check duplicate SKUs in file
    if mapping.get("product_sku") and mapping["product_sku"] in df.columns:
        dupes = df[df.duplicated(subset=[mapping["product_sku"], mapping.get("component_name", mapping["product_sku"])], keep=False)]
        if len(dupes) > 0:
            validation_issues.append({
                "severity": "Warning",
                "message": f"Found {len(dupes)} duplicate component records for the same Product SKU."
            })

    return {
        "filename": filename,
        "total_rows": total_rows,
        "columns": columns,
        "detected_mapping": mapping,
        "preview_data": preview_rows,
        "validation_issues": validation_issues,
        "can_import": not any(i["severity"] == "Error" for i in validation_issues)
    }

def commit_imported_records(db: Session, file_bytes: bytes, filename: str, mapping: Dict[str, str], actor_name: str = "Elena Rostova") -> Dict[str, Any]:
    """
    Commits validated file data into database with source provenance tracking,
    conflict detection against existing specs without silent overwrites.
    """
    if filename.endswith(".csv"):
        df = pd.read_csv(io.BytesIO(file_bytes))
    else:
        df = pd.read_excel(io.BytesIO(file_bytes))

    # Create SourceDocument record
    doc = SourceDocument(
        filename=filename,
        file_type="BOM_IMPORT_FILE",
        upload_date=datetime.utcnow(),
        uploaded_by=actor_name,
        record_count=len(df),
        parse_status="Success",
        file_size_kb=round(len(file_bytes) / 1024.0, 1),
        provenance_metadata={"mapping": mapping}
    )
    db.add(doc)
    db.flush()

    sku_col = mapping.get("product_sku")
    name_col = mapping.get("product_name")
    cat_col = mapping.get("category")
    comp_col = mapping.get("component_name")
    mat_col = mapping.get("material_type")
    wgt_col = mapping.get("weight_g")
    pcr_col = mapping.get("declared_pcr_percent")
    supp_col = mapping.get("supplier_code")

    records_created = 0
    conflicts_detected = 0
    rejected_rows = []

    for idx, row in df.iterrows():
        sku_val = str(row[sku_col]).strip() if sku_col and pd.notna(row.get(sku_col)) else None
        if not sku_val:
            continue

        prod_name = str(row[name_col]).strip() if name_col and pd.notna(row.get(name_col)) else f"Imported Product {sku_val}"
        category = str(row[cat_col]).strip() if cat_col and pd.notna(row.get(cat_col)) else "Personal Care"
        comp_name = str(row[comp_col]).strip() if comp_col and pd.notna(row.get(comp_col)) else "Packaging Component"
        mat_type = str(row[mat_col]).strip() if mat_col and pd.notna(row.get(mat_col)) else None

        # Never invent values: rows without a valid weight or material are rejected and reported
        try:
            wgt_val = float(row[wgt_col]) if wgt_col and pd.notna(row.get(wgt_col)) else None
        except (TypeError, ValueError):
            wgt_val = None
        if wgt_val is None or wgt_val <= 0 or not mat_type:
            rejected_rows.append({
                "row": int(idx) + 2, "sku": sku_val, "component": comp_name,
                "reason": "missing or invalid weight" if (wgt_val is None or wgt_val <= 0) else "missing material",
            })
            continue

        try:
            pcr_val = float(row[pcr_col]) if pcr_col and pd.notna(row.get(pcr_col)) else 0.0
        except (TypeError, ValueError):
            pcr_val = 0.0
        pcr_val = min(max(pcr_val, 0.0), 100.0)

        supp_code = str(row[supp_col]).strip() if supp_col and pd.notna(row.get(supp_col)) else None

        # Check existing product
        prod = db.query(Product).filter(Product.sku == sku_val).first()
        if not prod:
            prod = Product(
                sku=sku_val,
                name=prod_name,
                category=category,
                fill_volume_ml=0.0,
                net_weight_g=0.0,
                # Dimensions and volumes are unknown until supplied — 0 marks them as missing
                product_length_mm=0.0, product_width_mm=0.0, product_height_mm=0.0,
                pack_length_mm=0.0, pack_width_mm=0.0, pack_height_mm=0.0,
                annual_sales_units=0,
                status="Active"
            )
            db.add(prod)
            db.flush()

        # Find supplier if exists
        supplier_id = None
        if supp_code:
            s = db.query(Supplier).filter((Supplier.code == supp_code) | (Supplier.name.ilike(f"%{supp_code}%"))).first()
            if s:
                supplier_id = s.id

        # Check component conflict
        existing_comp = db.query(PackagingComponent).filter(
            PackagingComponent.product_id == prod.id,
            PackagingComponent.component_name.ilike(comp_name)
        ).first()

        if existing_comp:
            # Check weight or material conflict
            if abs(existing_comp.weight_g - wgt_val) >= 0.5:
                conflicts_detected += 1
                # Log Data Quality Finding for weight mismatch rather than silent overwrite!
                finding = DataQualityFinding(
                    product_id=prod.id,
                    component_id=existing_comp.id,
                    finding_code=f"DQE-IMP-{doc.id}-{existing_comp.id}",
                    title=f"Import Weight Conflict: {existing_comp.component_name}",
                    finding_type="Weight Mismatch",
                    severity="Medium",
                    erp_value=f"{existing_comp.weight_g:.1f} g (Existing Digital Twin)",
                    supplier_value=f"{wgt_val:.1f} g ({filename} Row #{idx+1})",
                    difference_val=f"{wgt_val - existing_comp.weight_g:+.1f} g",
                    confidence_score=0.91,
                    root_cause=f"Uploaded file '{filename}' specifies weight of {wgt_val}g differing from verified spec {existing_comp.weight_g}g.",
                    technical_implication="Import conflict preserved; existing spec maintained until human review.",
                    recommendation="Review and accept or reject the newly imported weight.",
                    suggested_fix=f"Review file provenance {filename} and harmonize.",
                    verification_status="Pending"
                )
                db.add(finding)
        else:
            # Create new component
            new_comp = PackagingComponent(
                product_id=prod.id,
                supplier_id=supplier_id,
                component_name=comp_name,
                component_role="Primary",
                material_type=mat_type,
                weight_g=wgt_val,
                erp_declared_weight_g=wgt_val,
                declared_pcr_percent=pcr_val,
                evidence_pcr_percent=0.0, # Imported claims start unverified until CoC provided
                source_reference=f"Imported from {filename} (Row #{idx+1})"
            )
            db.add(new_comp)
            records_created += 1

    # Log to Audit Trail
    audit = AuditLog(
        actor_name=actor_name,
        action_type="DATASET_IMPORTED",
        entity_type="SourceDocument",
        entity_id=doc.id,
        new_value=f"Imported {records_created} new components from {filename}",
        reason=f"Multi-source ingestion completed. Conflicts detected: {conflicts_detected}. Rows rejected: {len(rejected_rows)}.",
        evidence_reference=filename
    )
    db.add(audit)
    db.commit()

    return {
        "status": "success",
        "document_id": doc.id,
        "records_imported": records_created,
        "conflicts_detected": conflicts_detected,
        "rejected_rows": rejected_rows,
        "message": f"Ingested {filename}: {records_created} records saved, {conflicts_detected} conflicts routed to "
                   f"Data Quality review, {len(rejected_rows)} rows rejected for missing weight/material."
    }

