"""
PACKIQ AI - Data Quality & Diagnostic Engine
Deterministic rules that detect weight mismatches, recycling disruptors, unverified PCR claims,
missing / expired / expiring certificates, missing BOM elements and excessive empty space.

Findings are kept in sync with the data:
  * a condition that is still present refreshes its finding text with the current values;
  * a pending finding whose condition disappeared is marked "Auto-Resolved";
  * an auto-resolved finding whose condition returns is reopened as "Pending".
Human decisions (Accepted / Corrected / Rejected / Escalated) are never overwritten.
"""
import re
from typing import List, Dict, Any, Optional
from datetime import datetime
from sqlalchemy.orm import Session

from ..models import Product, DataQualityFinding
from .calculator import classify_material, MATERIAL_FAMILIES
from .evidence import supplier_cert_summary

# Weight mismatch tolerance: max(absolute, relative) — 1 g on a 300 g glass jar is noise, on a 2 g label it is 50%
WEIGHT_TOL_ABS_G = 0.5
WEIGHT_TOL_REL = 0.02

# Indicative EPR fee ranges (EUR per tonne) used only to size the exposure of a mis-declared weight.
# Real fees differ by country and eco-modulation; replace with your scheme's published tariffs.
EPR_FEE_RANGE_EUR_T = {
    "PET": (250, 800), "HDPE": (250, 800), "LDPE": (250, 800), "PP": (250, 800), "PS": (400, 1200),
    "MULTI": (400, 1200), "GLASS": (20, 100), "PAPER": (80, 250), "ALUMINIUM": (50, 300), "STEEL": (30, 150),
}

CONTAINER_WORDS = {"bottle", "jar", "tube", "can", "pot", "flacon", "vial", "pouch", "tin", "container",
                   "cylinder", "airless", "canister", "ampoule", "stick", "compact", "sachet"}

# Ground-truth defects intentionally planted in the demo seed (dataset author's answer key).
# Used to measure detection recall/precision honestly instead of reporting a hard-coded 100%.
GROUND_TRUTH_DEFECTS = {
    ("SKU-HC-101", "Weight Mismatch"), ("SKU-HC-101", "Recycling Disruptor"),
    ("SKU-HC-102", "Unverified PCR"),
    ("SKU-SK-201", "Excessive Empty Space"),
    ("SKU-BC-301", "Unverified PCR"), ("SKU-BC-301", "Recycling Disruptor"),
    ("SKU-SK-203", "Weight Mismatch"),
    ("SKU-SC-401", "Recycling Disruptor"),
    ("SKU-SK-204", "Recycling Disruptor"),
    ("SKU-FR-701", "Weight Mismatch"), ("SKU-FR-701", "Excessive Empty Space"),
    # Expired certificates: AlphaPlast (ISCC PLUS 2026-03-15) and LuxPump (ISO 14001 2025-08-31)
    ("SKU-HC-101", "Expired Certificate"), ("SKU-HC-102", "Expired Certificate"),
    ("SKU-SK-202", "Expired Certificate"), ("SKU-BC-301", "Expired Certificate"),
    ("SKU-SK-203", "Expired Certificate"), ("SKU-SC-401", "Expired Certificate"),
    ("SKU-SK-208", "Expired Certificate"), ("SKU-SK-209", "Expired Certificate"),
    # Suppliers with no certificates: EuroCaps, BioPolymer Tech
    ("SKU-HC-102", "Missing Certificate"), ("SKU-SK-203", "Missing Certificate"),
    ("SKU-SC-401", "Missing Certificate"), ("SKU-HC-103", "Missing Certificate"),
    ("SKU-SK-204", "Missing Certificate"), ("SKU-HC-105", "Missing Certificate"),
    ("SKU-BC-303", "Missing Certificate"), ("SKU-BC-304", "Missing Certificate"),
}
# The 20 SKUs of the demo seed that the answer key covers (imported SKUs are outside the benchmark)
BENCHMARK_SKUS = {
    "SKU-HC-101", "SKU-HC-102", "SKU-HC-103", "SKU-HC-104", "SKU-HC-105", "SKU-SK-201", "SKU-SK-202",
    "SKU-SK-203", "SKU-SK-204", "SKU-SK-205", "SKU-SK-206", "SKU-SK-207", "SKU-SK-208", "SKU-SK-209",
    "SKU-BC-301", "SKU-BC-302", "SKU-BC-303", "SKU-BC-304", "SKU-SC-401", "SKU-FR-701",
}
# Rules whose result depends on today's date are excluded from the fixed benchmark
TIME_DEPENDENT_TYPES = {"Certificate Expiring"}
RULE_CODE_PREFIXES = ("DQE-BOM-", "DQE-WGT-", "DQE-DISRUPT-", "DQE-PCR-", "DQE-CERT-", "DQE-MIN-")
HUMAN_DECIDED = {"Accepted", "Corrected", "Rejected", "Escalated"}


def _words(text: str) -> set:
    return set(re.findall(r"[a-z]+", (text or "").lower()))


def describe_disruptor(c) -> Dict[str, str]:
    """Explains the actual disruptor from the component's own specification text."""
    text = f"{c.material_type} {c.sub_material or ''} {c.pump_type or ''}".lower()
    if "spring" in text or (c.pump_type and "metal" in c.pump_type.lower()):
        alloy = re.search(r"(3\d\d)\s*stainless", text)
        metal = f"{alloy.group(1)} stainless steel" if alloy else "metal"
        return {
            "kind": "Metal Spring",
            "summary": f"PP body + {metal} spring",
            "root": f"The {c.component_name} uses an internal {metal} spring. Metal parts in a plastic stream cause "
                    "rejection at sorting and contaminate the recyclate.",
            "rec": "Switch to a metal-free mono-material (all-PP / all-PE) pump.",
            "fix": "Specify a mono-material polyolefin pump with plastic spring; requalify dosage and leak tests.",
        }
    if "carbon black" in text or "carbon-black" in text or ("opaque" in text and ("dark" in text or "black" in text)):
        return {
            "kind": "Carbon Black",
            "summary": "Carbon-black pigmented plastic",
            "root": f"The {c.component_name} is pigmented with carbon black, which absorbs near-infrared light, so "
                    "NIR sorters cannot identify the polymer and it is lost to residual waste.",
            "rec": "Use an NIR-detectable dark colourant or a lighter colour.",
            "fix": "Replace carbon-black masterbatch with NIR-detectable pigment; confirm with a sorting test.",
        }
    if any(k in text for k in ("foil", "abl", "laminate", "metallised", "metallized")):
        return {
            "kind": "Non-separable Laminate",
            "summary": "Multi-layer laminate with metal barrier",
            "root": f"The {c.component_name} is a non-separable multi-layer laminate ({c.sub_material}). The layers "
                    "cannot be separated in mechanical recycling.",
            "rec": "Move to a mono-material structure with a thin compatible barrier (e.g. EVOH-barrier mono-PE).",
            "fix": "Qualify a mono-PE tube with EVOH barrier ≤5% and verify product compatibility.",
        }
    return {
        "kind": "Sorting Disruptor",
        "summary": c.sub_material or c.material_type,
        "root": f"The {c.component_name} combines materials that cannot be separated ({c.sub_material or c.material_type}).",
        "rec": "Redesign as a mono-material or easily separable component.",
        "fix": "Engineer a separable or mono-material alternative and confirm with a design-for-recycling assessment.",
    }


def _epr_exposure(diff_g: float, material_type: str, sub: Optional[str], units: int) -> str:
    fam = classify_material(material_type, sub)
    lo, hi = EPR_FEE_RANGE_EUR_T.get(fam, (250, 800))
    tonnes = abs(diff_g) * (units or 0) / 1_000_000.0
    return (f"{tonnes:.2f} t/yr mis-declared → ~€{tonnes * lo:,.0f}–€{tonnes * hi:,.0f}/yr "
            f"(assumed EPR fee €{lo}–{hi}/t for {MATERIAL_FAMILIES[fam]['label']})")


def detect_findings(prod: Product) -> List[Dict[str, Any]]:
    """Returns finding specs for one product. Pure function of the product's current data."""
    from .assessment_engine import estimate_rightsizing, product_empty_space
    from .ppwr_rules import RULE_CONFIG

    out: List[Dict[str, Any]] = []
    comps = prod.components

    # 1. Missing primary container
    has_container = any(_words(c.component_name) & CONTAINER_WORDS for c in comps)
    if comps and not has_container:
        heaviest = max(comps, key=lambda c: c.weight_g or 0)
        # A dominant primary component (≥40% of mass) is treated as the container even without a keyword
        if (heaviest.component_role or "Primary") == "Primary" and \
                (heaviest.weight_g or 0) >= 0.4 * sum(c.weight_g or 0 for c in comps):
            has_container = True
    if not comps or not has_container:
        out.append(dict(
            component_id=None, code="DQE-BOM-001", title="Missing primary container in BOM",
            ftype="Missing BOM Element", severity="Critical", erp="No container component", supplier="N/A",
            diff="Container not identified", conf=0.9,
            root="No BOM component is recognisable as the primary container (bottle, jar, tube, can, pot, pouch…).",
            tech="Recyclability, recycled content and carbon cannot be assessed without the primary container.",
            fin="Assessment for this SKU is incomplete.",
            rec="Add the primary container with its material and weight.", fix="Add the container component."))

    for c in comps:
        # 2. ERP vs supplier weight mismatch (relative tolerance)
        if c.erp_declared_weight_g is not None:
            diff_g = round((c.weight_g or 0) - c.erp_declared_weight_g, 2)
            tol = max(WEIGHT_TOL_ABS_G, WEIGHT_TOL_REL * c.erp_declared_weight_g)
            if abs(diff_g) >= tol:
                diff_pct = round(abs(diff_g) / max(c.erp_declared_weight_g, 0.1) * 100, 1)
                out.append(dict(
                    component_id=c.id, code=f"DQE-WGT-{c.id}",
                    title=f"Weight mismatch: {c.component_name} ({diff_g:+}g)", ftype="Weight Mismatch",
                    severity="High" if diff_pct > 10 else "Medium",
                    erp=f"{c.erp_declared_weight_g:.1f} g (ERP)", supplier=f"{c.weight_g:.1f} g (supplier spec)",
                    diff=f"{diff_g:+} g ({diff_pct}%)", conf=0.97,
                    root=f"Supplier specification states {c.weight_g:.1f} g but the ERP material master holds "
                         f"{c.erp_declared_weight_g:.1f} g (tolerance ±{tol:.1f} g).",
                    tech="EPR declarations and carbon calculations use the wrong weight.",
                    fin=_epr_exposure(diff_g, c.material_type, c.sub_material, prod.annual_sales_units),
                    rec="Confirm the weight on a production sample and align ERP with the verified value.",
                    fix=f"Set ERP weight to {c.weight_g:.1f} g after QA weigh check."))

        # 3. Recycling disruptor
        if c.contains_metal_or_disruptor or (c.pump_type and "metal" in c.pump_type.lower()):
            d = describe_disruptor(c)
            out.append(dict(
                component_id=c.id, code=f"DQE-DISRUPT-{c.id}",
                title=f"Recycling disruptor: {d['kind']} in {c.component_name}", ftype="Recycling Disruptor",
                severity="High", erp=c.component_name, supplier=d["summary"], diff=d["kind"], conf=0.93,
                root=d["root"],
                tech="Counts as 0% recyclable in the PPWR Art. 6 recyclability performance calculation.",
                fin="Higher eco-modulated EPR fees for non-recyclable packaging in most EU schemes.",
                rec=d["rec"], fix=d["fix"]))

        # 4. Unverified recycled content claim
        decl, evid = c.declared_pcr_percent or 0, c.evidence_pcr_percent or 0
        if decl > 0 and evid < decl:
            out.append(dict(
                component_id=c.id, code=f"DQE-PCR-{c.id}",
                title=f"Unverified recycled content: {c.component_name} ({decl:.0f}% declared vs {evid:.0f}% verified)",
                ftype="Unverified PCR", severity="High" if decl - evid >= 20 else "Medium",
                erp=f"{decl:.0f}% PCR declared", supplier=f"{evid:.0f}% with chain of custody",
                diff=f"{decl - evid:.0f} pts unverified", conf=0.95,
                root=f"{decl:.0f}% recycled content is declared but only {evid:.0f}% is backed by chain-of-custody evidence.",
                tech="Only verified recycled content counts towards PPWR Art. 7 targets and on-pack claims.",
                fin="Unsubstantiated green claims risk enforcement under EU consumer protection rules.",
                rec="Obtain batch chain-of-custody certificates (ISCC PLUS, EuCertPlast) from the supplier.",
                fix=f"Use {evid:.0f}% in claims and calculations until evidence for {decl:.0f}% is uploaded."))

        # 5. Supplier certificates judged by real expiry date
        if c.supplier:
            s = supplier_cert_summary(c.supplier)
            supp = c.supplier
            if s["total"] == 0:
                out.append(dict(
                    component_id=c.id, code=f"DQE-CERT-MISS-{supp.id}",
                    title=f"No certificates on file for supplier '{supp.name}'", ftype="Missing Certificate",
                    severity="High", erp="Component sourced", supplier="0 certificates registered",
                    diff="No evidence", conf=0.99,
                    root=f"'{supp.name}' supplies {c.component_name} but has no certificates registered.",
                    tech="Supplier claims cannot be evidenced in the technical documentation.",
                    fin="Supplier may block compliant product launches.",
                    rec="Request ISO 14001 / chain-of-custody certificates.", fix="Upload supplier certificates."))
            elif not s["valid"] and s["expired"]:
                e = max(s["expired"], key=lambda x: x.expiry_date or "")
                out.append(dict(
                    component_id=c.id, code=f"DQE-CERT-EXP-{supp.id}",
                    title=f"Expired certificate for supplier '{supp.name}'", ftype="Expired Certificate",
                    severity="High" if (c.declared_pcr_percent or 0) > 0 else "Medium",
                    erp="Active supplier", supplier=f"{e.cert_type} expired {e.expiry_date}",
                    diff="Renewal overdue", conf=0.99,
                    root=f"{e.cert_type} certificate {e.cert_number} expired on {e.expiry_date} and no valid certificate replaces it.",
                    tech="Evidence for this supplier's components is no longer valid.",
                    fin="Recycled content and conformity claims relying on it are unsupported.",
                    rec="Request the renewed certificate and audit report.", fix="Upload renewed certificate."))
            elif s["expiring"] and len(s["expiring"]) == len(s["valid"]):
                e, days = min(s["expiring"], key=lambda x: x[1])
                out.append(dict(
                    component_id=c.id, code=f"DQE-CERT-SOON-{supp.id}",
                    title=f"Certificate expiring in {days} days for supplier '{supp.name}'",
                    ftype="Certificate Expiring", severity="Low", erp="Valid today",
                    supplier=f"{e.cert_type} expires {e.expiry_date}", diff=f"{days} days left", conf=0.99,
                    root=f"The only valid certificate ({e.cert_type} {e.cert_number}) expires on {e.expiry_date}.",
                    tech="Evidence gap opens on expiry unless renewed.", fin="Prevents a future evidence gap.",
                    rec="Ask the supplier for the renewal audit date.", fix="Schedule renewal before expiry."))

    # 6. Empty space above internal target
    es = product_empty_space(prod)
    target = RULE_CONFIG["empty_space_internal_target_pct"]
    if not es.get("data_missing") and es["empty_space_pct"] > target:
        rs = estimate_rightsizing(prod)
        legal = RULE_CONFIG["empty_space_legal_max_pct"]
        ratio = es["empty_space_pct"]
        td = rs.get("target_dims_mm", {})
        out.append(dict(
            component_id=None, code=f"DQE-MIN-{prod.id}",
            title=f"Excessive empty space ({ratio:.1f}% vs {target:.0f}% target)", ftype="Excessive Empty Space",
            severity="High" if ratio > legal else "Medium",
            erp=f"Outer pack {prod.pack_length_mm:g}×{prod.pack_width_mm:g}×{prod.pack_height_mm:g} mm",
            supplier=f"Product {prod.product_length_mm:g}×{prod.product_width_mm:g}×{prod.product_height_mm:g} mm",
            diff=f"{ratio:.1f}% empty", conf=0.98,
            root=f"Pack volume {es['pack_vol_cm3']:.0f} cm³ holds a {es['product_vol_cm3']:.0f} cm³ product, "
                 f"leaving {ratio:.1f}% empty space.",
            tech=("Exceeds the 50% empty-space maximum of PPWR Art. 24." if ratio > legal else
                  "Within the 50% legal maximum but above the 40% PACKIQ minimisation target (Art. 10)."),
            fin=(f"Right-sizing saves ~{rs['material_saved_g_per_unit']:.1f} g board/unit "
                 f"(€{rs['material_saved_eur_per_unit'] * (prod.annual_sales_units or 0):,.0f}/yr)"
                 if rs.get("has_secondary_pack") else "No outer-pack component recorded to size the saving."),
            rec="Right-size the outer pack to the product contour and remove inserts.",
            fix=(f"Resize to {td.get('l'):g}×{td.get('w'):g}×{td.get('h'):g} mm → {rs['new_empty_pct']:.1f}% empty space."
                 if td else "Record dimensions to compute target size.")))
    return out


def _apply(f: DataQualityFinding, spec: Dict[str, Any]) -> None:
    f.component_id = spec["component_id"]
    f.title = spec["title"][:255]
    f.finding_type = spec["ftype"]
    f.severity = spec["severity"]
    f.erp_value = spec["erp"][:255]
    f.supplier_value = spec["supplier"][:255]
    f.difference_val = spec["diff"][:255]
    f.confidence_score = spec["conf"]
    f.root_cause = spec["root"]
    f.technical_implication = spec["tech"]
    f.financial_exposure_est = spec["fin"][:100] if spec["fin"] else None
    f.recommendation = spec["rec"]
    f.suggested_fix = spec["fix"]


def analyze_data_quality(db: Session, product_id: int = None) -> List[DataQualityFinding]:
    q = db.query(Product)
    if product_id:
        q = q.filter(Product.id == product_id)
    products = q.all()

    touched: List[DataQualityFinding] = []
    for prod in products:
        specs = detect_findings(prod)
        live_codes = {s["code"] for s in specs}
        existing = {f.finding_code: f for f in db.query(DataQualityFinding)
                    .filter(DataQualityFinding.product_id == prod.id).all()}

        for spec in specs:
            f = existing.get(spec["code"])
            if f is None:
                f = DataQualityFinding(product_id=prod.id, finding_code=spec["code"],
                                       verification_status="Pending", created_at=datetime.utcnow())
                db.add(f)
            elif f.verification_status == "Auto-Resolved":
                f.verification_status = "Pending"
                f.resolution_notes = "Reopened: condition detected again."
            _apply(f, spec)
            f.is_planted_error = (prod.sku, spec["ftype"]) in GROUND_TRUTH_DEFECTS
            touched.append(f)

        for code, f in existing.items():
            # Only findings produced by these rules can be auto-resolved (import conflicts etc. stay open)
            if not code.startswith(RULE_CODE_PREFIXES):
                continue
            if code not in live_codes and f.verification_status not in HUMAN_DECIDED | {"Auto-Resolved"}:
                f.verification_status = "Auto-Resolved"
                f.resolution_notes = "Condition no longer present in current data."
                f.reviewed_by = "PACKIQ Rules Engine"
                f.reviewed_at = datetime.utcnow()
    db.flush()
    db.commit()
    return touched


def benchmark_metrics(db: Session) -> Dict[str, Any]:
    """Recall / precision of the rules against the seeded answer key (time-dependent rules excluded)."""
    findings = db.query(DataQualityFinding).filter(DataQualityFinding.verification_status != "Auto-Resolved").all()
    seeded_skus = BENCHMARK_SKUS
    detected = {(f.product.sku, f.finding_type) for f in findings
                if f.product and f.product.sku in seeded_skus and f.finding_type not in TIME_DEPENDENT_TYPES}
    tp = detected & GROUND_TRUTH_DEFECTS
    fp = detected - GROUND_TRUTH_DEFECTS
    fn = GROUND_TRUTH_DEFECTS - detected
    return {
        "known_planted_errors": len(GROUND_TRUTH_DEFECTS),
        "planted_errors_detected": len(tp),
        "detection_recall_pct": round(len(tp) / len(GROUND_TRUTH_DEFECTS) * 100, 1),
        "precision_pct": round(len(tp) / max(len(tp) + len(fp), 1) * 100, 1),
        "false_positives": sorted(f"{s}: {t}" for s, t in fp),
        "missed": sorted(f"{s}: {t}" for s, t in fn),
        "method": "Compared (SKU, finding type) pairs against the seeded answer key; date-dependent rules excluded.",
    }
