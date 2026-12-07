"""
PACKIQ AI - Live Assessment Engine
Recomputes every product's assessment (circularity, recyclability grade, PCR, carbon, empty space,
PPWR status, data completeness, savings) from the current digital-twin records.
Called on startup and after every data change so no screen ever shows stale, pre-seeded numbers.
"""
from datetime import datetime
from typing import Dict, Any, List, Optional
from sqlalchemy.orm import Session

from ..models import Product, ProductAssessment
from .calculator import (
    calculate_component_carbon, calculate_component_cost, calculate_empty_space_ratio,
    calculate_circularity_score, calculate_recyclability_performance, classify_material, is_plastic,
)
from .ppwr_rules import assess_product_ppwr, overall_status, RULE_CONFIG, pcr_target_for

# Clearance added around the primary product when proposing a right-sized outer pack (mm)
RIGHTSIZE_CLEARANCE_MM = {"l": 4.0, "w": 4.0, "h": 6.0}


def component_dict(c) -> Dict[str, Any]:
    return {
        "id": c.id, "name": c.component_name, "component_name": c.component_name,
        "role": c.component_role, "material_type": c.material_type, "sub_material": c.sub_material,
        "weight_g": c.weight_g or 0.0, "evidence_pcr_percent": c.evidence_pcr_percent or 0.0,
        "declared_pcr_percent": c.declared_pcr_percent or 0.0,
        "recyclability_designation": c.recyclability_designation,
        "contains_metal_or_disruptor": bool(c.contains_metal_or_disruptor or
                                            (c.pump_type and "metal" in c.pump_type.lower())),
    }


def product_empty_space(p: Product) -> Dict[str, Any]:
    return calculate_empty_space_ratio(
        p.product_length_mm, p.product_width_mm, p.product_height_mm,
        p.pack_length_mm, p.pack_width_mm, p.pack_height_mm)


def secondary_pack_components(p: Product):
    """Outer pack = components marked Secondary/Tertiary, else paper-based components."""
    sec = [c for c in p.components if (c.component_role or "").lower() in ("secondary", "tertiary")]
    if sec:
        return sec
    return [c for c in p.components if classify_material(c.material_type, c.sub_material) == "PAPER"]


def estimate_rightsizing(p: Product) -> Dict[str, Any]:
    """
    Proposes outer-pack dimensions = product + clearance, and estimates the material saved.
    Board mass scales with surface area, so saving = 1 - (new area / old area).
    """
    es = product_empty_space(p)
    if es.get("data_missing"):
        return {"applicable": False, "reason": "dimensions missing"}
    target = {
        "l": round(p.product_length_mm + RIGHTSIZE_CLEARANCE_MM["l"], 1),
        "w": round(p.product_width_mm + RIGHTSIZE_CLEARANCE_MM["w"], 1),
        "h": round(p.product_height_mm + RIGHTSIZE_CLEARANCE_MM["h"], 1),
    }
    # Never propose a pack larger than the current one in any dimension
    target = {k: min(v, cur) for (k, v), cur in zip(target.items(),
              (p.pack_length_mm, p.pack_width_mm, p.pack_height_mm))}
    new_es = calculate_empty_space_ratio(
        p.product_length_mm, p.product_width_mm, p.product_height_mm, target["l"], target["w"], target["h"])

    def area(l, w, h):
        return 2 * (l * w + l * h + w * h)

    old_a = area(p.pack_length_mm, p.pack_width_mm, p.pack_height_mm)
    new_a = area(target["l"], target["w"], target["h"])
    area_saving = max(0.0, 1.0 - new_a / old_a) if old_a else 0.0

    sec = secondary_pack_components(p)
    sec_weight = sum(c.weight_g or 0 for c in sec)
    saved_g = sec_weight * area_saving
    saved_cost = sum(calculate_component_cost((c.weight_g or 0) * area_saving, c.material_type,
                                              c.evidence_pcr_percent, c.sub_material) for c in sec)
    saved_carbon = sum(calculate_component_carbon((c.weight_g or 0) * area_saving, c.material_type,
                                                  c.evidence_pcr_percent, c.sub_material) for c in sec)
    return {
        "applicable": True,
        "target_dims_mm": target,
        "current_empty_pct": es["empty_space_pct"],
        "new_empty_pct": new_es["empty_space_pct"],
        "pack_volume_reduction_pct": round(max(0.0, 1 - new_es["pack_vol_cm3"] / es["pack_vol_cm3"]) * 100, 1)
        if es["pack_vol_cm3"] else 0.0,
        "secondary_weight_g": round(sec_weight, 1),
        "material_saved_g_per_unit": round(saved_g, 2),
        "material_saved_eur_per_unit": round(saved_cost, 4),
        "carbon_saved_kg_per_unit": round(saved_carbon, 5),
        "has_secondary_pack": bool(sec),
    }


def completeness_checks(p: Product) -> List[Dict[str, Any]]:
    """Each check is a concrete data field needed for a defensible assessment."""
    checks = [
        {"check": "Product dimensions recorded", "ok": all((v or 0) > 0 for v in
                  (p.product_length_mm, p.product_width_mm, p.product_height_mm))},
        {"check": "Outer pack dimensions recorded", "ok": all((v or 0) > 0 for v in
                  (p.pack_length_mm, p.pack_width_mm, p.pack_height_mm))},
        {"check": "Annual sales volume recorded", "ok": (p.annual_sales_units or 0) > 0},
        {"check": "At least one BOM component", "ok": len(p.components) > 0},
    ]
    for c in p.components:
        n = c.component_name
        checks += [
            {"check": f"{n}: weight > 0", "ok": (c.weight_g or 0) > 0},
            {"check": f"{n}: ERP weight available", "ok": c.erp_declared_weight_g is not None},
            {"check": f"{n}: ERP and supplier weight agree",
             "ok": c.erp_declared_weight_g is None or
                   abs(c.erp_declared_weight_g - (c.weight_g or 0)) < max(0.5, 0.02 * (c.erp_declared_weight_g or 0))},
            {"check": f"{n}: supplier linked", "ok": c.supplier_id is not None},
            {"check": f"{n}: material specification detail", "ok": bool(c.sub_material and c.sub_material != "None")},
            {"check": f"{n}: PCR claim backed by evidence",
             "ok": (c.declared_pcr_percent or 0) <= (c.evidence_pcr_percent or 0) + 0.01},
        ]
    return checks


def compute_assessment(p: Product) -> Dict[str, Any]:
    comps = [component_dict(c) for c in p.components]
    es = product_empty_space(p)
    empty_pct = es["empty_space_pct"]
    circ = calculate_circularity_score(comps, empty_pct, bool(p.is_refill_system))
    recyc = calculate_recyclability_performance(comps)

    total_w = sum(c["weight_g"] for c in comps)
    decl = sum(c["weight_g"] * c["declared_pcr_percent"] / 100 for c in comps)
    evid = sum(c["weight_g"] * c["evidence_pcr_percent"] / 100 for c in comps)
    plastic = [c for c in comps if is_plastic(c["material_type"], c["sub_material"])]
    pw = sum(c["weight_g"] for c in plastic)
    p_decl = sum(c["weight_g"] * c["declared_pcr_percent"] / 100 for c in plastic)
    p_evid = sum(c["weight_g"] * c["evidence_pcr_percent"] / 100 for c in plastic)

    carbon_g = sum(calculate_component_carbon(c["weight_g"], c["material_type"], c["evidence_pcr_percent"],
                                              c["sub_material"]) for c in comps) * 1000.0
    cost_eur = sum(calculate_component_cost(c["weight_g"], c["material_type"], c["evidence_pcr_percent"],
                                            c["sub_material"]) for c in comps)
    units = p.annual_sales_units or 0

    cards = assess_product_ppwr(p, p.components, empty_pct, es.get("data_missing", False))
    status = overall_status(cards)

    checks = completeness_checks(p)
    completeness = round(sum(1 for c in checks if c["ok"]) / max(len(checks), 1) * 100.0, 1)

    # Potential savings: only what can be calculated — outer-pack material saved by right-sizing
    rs = estimate_rightsizing(p)
    savings = 0.0
    if rs.get("applicable") and empty_pct > RULE_CONFIG["empty_space_internal_target_pct"]:
        savings = round(rs["material_saved_eur_per_unit"] * units, 2)

    return {
        "completeness_pct": completeness,
        "circularity_score": circ["circularity_score"],
        "indicative_grade": circ["indicative_grade"],
        "declared_pcr_pct": round(decl / total_w * 100, 1) if total_w else 0.0,
        "verified_pcr_pct": round(evid / total_w * 100, 1) if total_w else 0.0,
        "plastic_declared_pcr_pct": round(p_decl / pw * 100, 1) if pw else 0.0,
        "plastic_verified_pcr_pct": round(p_evid / pw * 100, 1) if pw else 0.0,
        "empty_space_pct": empty_pct,
        "carbon_gco2": round(carbon_g, 1),
        "annual_carbon_tonnes": round(carbon_g * units / 1_000_000.0, 2),
        "material_cost_eur_per_unit": round(cost_eur, 4),
        "potential_savings_eur": savings,
        "compliance_status": status,
        "summary": {
            "breakdown": circ["breakdown"],
            "empty_space": es,
            "recyclability": recyc,
            "ppwr_cards": cards,
            "pcr_target": pcr_target_for(p, p.components),
            "completeness_checks": checks,
            "rightsizing": rs,
            "total_weight_g": round(total_w, 2),
            "plastic_weight_g": round(pw, 2),
            "savings_method": "Outer-pack board saved by right-sizing (area-proportional) × material €/kg × annual units. "
                              "EPR fee effects are not included.",
            "computed_at": datetime.utcnow().isoformat(timespec="seconds") + "Z",
        },
    }


def recompute_product(db: Session, p: Product) -> ProductAssessment:
    r = compute_assessment(p)
    a = p.assessments[-1] if p.assessments else None
    if a is None:
        a = ProductAssessment(product_id=p.id)
        db.add(a)
        p.assessments.append(a)
    a.assessment_date = datetime.utcnow()
    a.completeness_pct = r["completeness_pct"]
    a.circularity_score = r["circularity_score"]
    a.indicative_recyclass_grade = r["indicative_grade"]
    a.declared_pcr_pct = r["declared_pcr_pct"]
    a.verified_pcr_pct = r["verified_pcr_pct"]
    a.empty_space_ratio_pct = r["empty_space_pct"]
    a.carbon_footprint_gco2 = r["carbon_gco2"]
    a.annual_carbon_tonnes = r["annual_carbon_tonnes"]
    a.potential_savings_eur = r["potential_savings_eur"]
    a.compliance_status = r["compliance_status"]
    summary = dict(r["summary"])
    summary.update({k: r[k] for k in ("plastic_declared_pcr_pct", "plastic_verified_pcr_pct",
                                      "material_cost_eur_per_unit")})
    a.summary_json = summary
    return a


def recompute_all(db: Session, product_id: Optional[int] = None) -> int:
    q = db.query(Product)
    if product_id:
        q = q.filter(Product.id == product_id)
    products = q.all()
    for p in products:
        recompute_product(db, p)
    db.commit()
    return len(products)


def refresh_everything(db: Session, product_id: Optional[int] = None) -> None:
    """Certificate dates → diagnostics → assessments. Use after any data change."""
    from .evidence import sync_certificate_statuses
    from .data_quality import analyze_data_quality
    sync_certificate_statuses(db)
    analyze_data_quality(db, product_id)
    recompute_all(db, product_id)
