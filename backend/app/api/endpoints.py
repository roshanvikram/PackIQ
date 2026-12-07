"""
PACKIQ AI - REST API Endpoints
Every figure returned here is calculated from the current database records by the services layer.
"""
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, Request
from sqlalchemy.orm import Session
from typing import List, Dict, Any, Optional
from datetime import datetime, date
import json
import time

from ..database import get_db
from ..models import (
    User, Product, PackagingComponent, Supplier, Certificate, DataQualityFinding,
    ProductAssessment, EngineeringScenario, RoadmapAction, AuditLog, SourceDocument
)
from ..services.calculator import (
    calculate_component_carbon, calculate_component_cost, calculate_empty_space_ratio,
    calculate_circularity_score, calculate_recyclability_performance, simulate_engineering_change,
    classify_material, is_plastic, MATERIAL_FAMILIES,
)
from ..services.data_quality import analyze_data_quality, benchmark_metrics, describe_disruptor
from ..services.ppwr_rules import (
    PPWR_REQUIREMENTS, RULESET_VERSION, RULE_CONFIG, assess_product_ppwr, overall_status, pcr_target_for,
)
from ..services.assessment_engine import (
    refresh_everything, recompute_all, component_dict, product_empty_space, estimate_rightsizing,
    compute_assessment,
)
from ..services.evidence import certificate_state, supplier_cert_summary
from ..services.optimizer import optimize_product, compliance_timeline
from ..services.ai_assistant import query_ai_assistant
from ..services.auth import (
    DEMO_EMAILS, EMAIL_RE, demo_enabled, hash_password, issue_token, password_problem, user_by_email, verify_password,
)
from ..services.ingestion import analyze_uploaded_file, commit_imported_records
from ..services.vision_ai import analyze_vision_packaging, simulate_vision_changes, PRESET_PRODUCTS

router = APIRouter()

VALID_DECISIONS = {"Accepted", "Corrected", "Rejected", "Escalated", "Request Evidence",
                   "Accept", "Correct", "Reject", "Escalate"}
DECISION_ALIASES = {"Accept": "Accepted", "Correct": "Corrected", "Reject": "Rejected", "Escalate": "Escalated"}
VALID_SUPPLIER_STATUS = {"Verified", "Pending", "Action Required", "Rejected"}
VALID_DESIGNATIONS = {"Compatible", "Limited", "Incompatible"}


def _latest(p: Product) -> Optional[ProductAssessment]:
    return p.assessments[-1] if p.assessments else None


def _summary(p: Product) -> Dict[str, Any]:
    a = _latest(p)
    return (a.summary_json or {}) if a else {}


def _user_dict(u: User) -> Dict[str, Any]:
    return {"id": u.id, "name": u.name, "email": u.email,
            "company_name": u.company_name or "L'Aura Group Intl.", "role": u.role,
            "is_demo": (u.email or "").lower() in DEMO_EMAILS}


def _session(u: User, db: Session) -> Dict[str, Any]:
    u.last_login_at = datetime.utcnow()
    db.commit()
    t = issue_token(u.id)
    return {"status": "success", "user": _user_dict(u), "token": t["token"], "expires_at": t["expires_at"]}


def current_user(request: Request, db: Session = Depends(get_db)) -> User:
    """The signed-in user (set by the session middleware)."""
    uid = getattr(request.state, "user_id", None)
    user = db.query(User).filter(User.id == uid).first() if uid else None
    if not user:
        raise HTTPException(status_code=401, detail="Sign in required")
    return user


def _actor(u: User) -> str:
    return f"{u.name} ({u.role})" if u.role else u.name


# Failed sign-in throttling: 5 failures per email locks sign-in for 5 minutes (in memory)
_FAILED: Dict[str, List[float]] = {}
LOCK_AFTER, LOCK_SECONDS = 5, 300


def _check_lock(email: str):
    now = time.time()
    attempts = [t for t in _FAILED.get(email, []) if now - t < LOCK_SECONDS]
    _FAILED[email] = attempts
    if len(attempts) >= LOCK_AFTER:
        wait = int(LOCK_SECONDS - (now - attempts[0]))
        raise HTTPException(status_code=429, detail=f"Too many failed attempts. Try again in {max(wait, 1)} seconds.")


# ---------------- AUTHENTICATION ----------------
@router.post("/auth/login")
def login_endpoint(payload: Dict[str, Any], db: Session = Depends(get_db)):
    email = (payload.get("email") or "").strip().lower()
    password = payload.get("password") or ""
    if not EMAIL_RE.match(email) or not password:
        raise HTTPException(status_code=400, detail="Enter your email and password.")
    _check_lock(email)
    user = user_by_email(db, email)
    if user and not user.password_hash:
        raise HTTPException(status_code=409, detail="This account has no password yet. Use Create account with the same email to set one.")
    if not user or not verify_password(password, user.password_hash):
        _FAILED.setdefault(email, []).append(time.time())
        raise HTTPException(status_code=401, detail="Email or password is incorrect.")
    _FAILED.pop(email, None)
    return _session(user, db)


@router.post("/auth/signup")
def signup_endpoint(payload: Dict[str, Any], db: Session = Depends(get_db)):
    name = (payload.get("name") or "").strip()
    email = (payload.get("email") or "").strip().lower()
    company = (payload.get("company_name") or "").strip() or "My Company"
    role = (payload.get("role") or "Packaging Engineer").strip()
    password = payload.get("password") or ""
    if not name:
        raise HTTPException(status_code=400, detail="Enter your full name.")
    if not EMAIL_RE.match(email):
        raise HTTPException(status_code=400, detail="Enter a valid work email.")
    if email in DEMO_EMAILS:
        raise HTTPException(status_code=400, detail="That email belongs to a demo persona — use the demo buttons instead.")
    problem = password_problem(password)
    if problem:
        raise HTTPException(status_code=400, detail=problem)
    existing = user_by_email(db, email)
    if existing and existing.password_hash:
        raise HTTPException(status_code=409, detail="An account with this email already exists. Sign in instead.")
    if existing:
        # Account created before passwords existed: let its owner set one now
        existing.password_hash = hash_password(password)
        existing.name = name or existing.name
        existing.company_name = company
        existing.role = role
        user = existing
    else:
        user = User(name=name, email=email, company_name=company, role=role, password_hash=hash_password(password))
        db.add(user)
    db.commit()
    db.refresh(user)
    return {**_session(user, db), "message": "Account created."}


@router.post("/auth/demo")
def demo_login(payload: Dict[str, Any], db: Session = Depends(get_db)):
    if not demo_enabled():
        raise HTTPException(status_code=403, detail="Demo access is disabled on this server.")
    email = (payload.get("email") or "").strip().lower()
    if email not in DEMO_EMAILS:
        raise HTTPException(status_code=400, detail="Not a demo persona.")
    user = user_by_email(db, email)
    if not user:
        raise HTTPException(status_code=404, detail="Demo persona not found.")
    return _session(user, db)


@router.get("/auth/demo-users")
def get_demo_users(db: Session = Depends(get_db)):
    if not demo_enabled():
        return []
    return [_user_dict(u) for u in db.query(User).all() if (u.email or "").lower() in DEMO_EMAILS]


@router.get("/auth/me")
def me(user: User = Depends(current_user)):
    return {"user": _user_dict(user)}


# ---------------- RECALCULATION ----------------
@router.post("/recalculate")
def recalculate_portfolio(db: Session = Depends(get_db)):
    """Re-runs certificate-date checks, diagnostics and all assessments from current data."""
    started = datetime.utcnow()
    refresh_everything(db)
    n = db.query(Product).count()
    return {"status": "success", "products_recalculated": n,
            "duration_ms": int((datetime.utcnow() - started).total_seconds() * 1000),
            "ruleset": RULESET_VERSION}


# ---------------- PUBLIC LANDING STATS ----------------
@router.get("/public/stats")
def public_stats(db: Session = Depends(get_db)):
    assessments = [a for a in (_latest(p) for p in db.query(Product).all()) if a]
    n = len(assessments)
    return {
        "products_assessed": n,
        "completeness_pct": round(sum(a.completeness_pct for a in assessments) / n, 1) if n else 0,
        "average_circularity": round(sum(a.circularity_score for a in assessments) / n, 1) if n else 0,
        "annual_carbon_tonnes": round(sum(a.annual_carbon_tonnes for a in assessments), 1),
        "open_findings": db.query(DataQualityFinding).filter(DataQualityFinding.verification_status == "Pending").count(),
        "benchmark": {k: v for k, v in benchmark_metrics(db).items() if k in ("detection_recall_pct", "precision_pct", "known_planted_errors")},
        "rules_modelled": len(PPWR_REQUIREMENTS),
        "status_distribution": [sum(1 for a in assessments if a.compliance_status == st)
                                for st in ("Compliant", "At Risk", "Non-Compliant")],
        "supplier_distribution": [sum(1 for s in db.query(Supplier).all() if s.verification_status == st)
                                  for st in ("Verified", "Pending", "Action Required")],
        "material_distribution": _material_shares(db),
    }


def _material_shares(db: Session) -> List[float]:
    kg: Dict[str, float] = {}
    for p in db.query(Product).all():
        for c in p.components:
            fam = MATERIAL_FAMILIES[classify_material(c.material_type, c.sub_material)]["label"]
            kg[fam] = kg.get(fam, 0.0) + (c.weight_g or 0) * (p.annual_sales_units or 0)
    top = sorted(kg.values(), reverse=True)
    return [round(v, 1) for v in top[:3]] + ([round(sum(top[3:]), 1)] if len(top) > 3 else [])


# ---------------- MODULE 1: EXECUTIVE DASHBOARD ----------------
def _priority_actions(products: List[Product], findings: List[DataQualityFinding]) -> List[Dict[str, Any]]:
    """Builds the top actions from live findings and assessments, ranked by affected annual volume."""
    open_f = [f for f in findings if f.verification_status in ("Pending", "Escalated")]
    groups = {
        "Recycling Disruptor": ("Remove recycling disruptors (pumps, carbon black, laminates)", "High"),
        "Excessive Empty Space": ("Right-size outer packs above the 40% empty-space target", "High"),
        "Unverified PCR": ("Obtain chain-of-custody evidence for declared recycled content", "High"),
        "Weight Mismatch": ("Align ERP weights with verified supplier specifications", "Medium"),
        "Expired Certificate": ("Renew expired supplier certificates", "Medium"),
        "Missing Certificate": ("Collect certificates from undocumented suppliers", "Medium"),
        "Missing BOM Element": ("Complete missing BOM elements", "High"),
    }
    by_id = {p.id: p for p in products}
    actions = []
    for ftype, (title, urgency) in groups.items():
        fs = [f for f in open_f if f.finding_type == ftype]
        if not fs:
            continue
        pids = sorted({f.product_id for f in fs})
        prods = [by_id[i] for i in pids if i in by_id]
        units = sum(p.annual_sales_units or 0 for p in prods)
        gain = ""
        if ftype == "Recycling Disruptor":
            gains = []
            for p in prods:
                opt = optimize_product(p, only=["disruptor"])
                gains.append(opt["deltas"]["delta_circularity"])
            gain = f"+{sum(gains) / max(len(gains), 1):.1f} circularity pts avg"
        elif ftype == "Excessive Empty Space":
            eur = sum((estimate_rightsizing(p).get("material_saved_eur_per_unit", 0) or 0) * (p.annual_sales_units or 0)
                      for p in prods)
            gain = f"€{eur:,.0f}/yr board saving"
        elif ftype == "Unverified PCR":
            gain = "Protects recycled-content claims"
        elif ftype == "Weight Mismatch":
            gain = "Accurate EPR & carbon reporting"
        else:
            gain = "Restores valid evidence"
        actions.append({
            "title": title,
            "impact": f"{len(fs)} open finding(s) across {len(prods)} SKU(s), {units:,} units/yr",
            "urgency": urgency,
            "affected_skus": ", ".join(p.sku for p in prods[:4]) + (f" +{len(prods) - 4}" if len(prods) > 4 else ""),
            "potential_gain": gain,
            "_units": units,
            "_rank": (0 if urgency == "High" else 1, -units),
        })
    actions.sort(key=lambda a: a["_rank"])
    for a in actions:
        a.pop("_units"), a.pop("_rank")
    return actions[:4]


@router.get("/overview")
def get_dashboard_overview(db: Session = Depends(get_db)):
    products = db.query(Product).all()
    if not products:
        return {"kpi_cards": {"total_products": 0}, "risk_distribution": {}, "material_distribution": [],
                "supplier_rankings": [], "priority_actions": []}
    assessments = [a for a in (_latest(p) for p in products) if a]
    findings = db.query(DataQualityFinding).filter(DataQualityFinding.verification_status != "Auto-Resolved").all()
    suppliers = db.query(Supplier).all()
    n = max(len(assessments), 1)

    # Portfolio PCR is mass-weighted over plastic, not an average of per-product percentages
    plastic_g = decl_g = evid_g = 0.0
    material_kg: Dict[str, float] = {}
    for p in products:
        units = p.annual_sales_units or 0
        for c in p.components:
            label = MATERIAL_FAMILIES[classify_material(c.material_type, c.sub_material)]["label"]
            material_kg[label] = material_kg.get(label, 0.0) + (c.weight_g or 0) * units / 1000.0
            if is_plastic(c.material_type, c.sub_material):
                plastic_g += (c.weight_g or 0) * units
                decl_g += (c.weight_g or 0) * units * (c.declared_pcr_percent or 0) / 100
                evid_g += (c.weight_g or 0) * units * (c.evidence_pcr_percent or 0) / 100

    verified_suppliers = [s for s in suppliers if s.verification_status == "Verified"]
    supplier_rankings = []
    for s in suppliers:
        cs = supplier_cert_summary(s)
        supplier_rankings.append({
            "id": s.id, "name": s.name, "code": s.code, "country": s.country,
            "score": s.overall_score, "risk_tier": s.risk_tier, "status": s.verification_status,
            "active_certs": len(cs["valid"]), "expired_certs": len(cs["expired"]),
            "verification_conflict": s.verification_status == "Verified" and not cs["valid"],
        })

    status_counts = {"Compliant": 0, "At Risk": 0, "Non-Compliant": 0}
    for a in assessments:
        status_counts[a.compliance_status] = status_counts.get(a.compliance_status, 0) + 1

    return {
        "kpi_cards": {
            "total_products": len(products),
            "completeness_pct": round(sum(a.completeness_pct for a in assessments) / n, 1),
            "critical_compliance_gaps": len([f for f in findings if f.severity in ("Critical", "High")
                                             and f.verification_status in ("Pending", "Escalated")]),
            "supplier_verification_pct": round(len(verified_suppliers) / max(len(suppliers), 1) * 100, 1),
            "verified_suppliers": len(verified_suppliers),
            "total_suppliers": len(suppliers),
            "average_circularity_score": round(sum(a.circularity_score for a in assessments) / n, 1),
            "declared_pcr_pct": round(decl_g / plastic_g * 100, 1) if plastic_g else 0.0,
            "verified_pcr_pct": round(evid_g / plastic_g * 100, 1) if plastic_g else 0.0,
            "annual_carbon_tonnes": round(sum(a.annual_carbon_tonnes for a in assessments), 1),
            "potential_savings_eur": round(sum(a.potential_savings_eur for a in assessments), 0),
            "total_detected_conflicts": len([f for f in findings if f.finding_type in ("Weight Mismatch", "Material Conflict")
                                             and f.verification_status in ("Pending", "Escalated")]),
            "pending_human_reviews": len([f for f in findings if f.verification_status == "Pending"]),
            "compliant_products": status_counts.get("Compliant", 0),
        },
        "risk_distribution": status_counts,
        "material_distribution": [{"material": m, "weight_kg": round(w, 1)}
                                  for m, w in sorted(material_kg.items(), key=lambda x: x[1], reverse=True)],
        "material_distribution_basis": "Annual packaging mass (component weight × annual units)",
        "supplier_rankings": supplier_rankings,
        "priority_actions": _priority_actions(products, findings),
        "ruleset": RULESET_VERSION,
    }


# ---------------- MODULE 2: DATA INGESTION ----------------
@router.post("/ingest/analyze")
async def analyze_file_endpoint(file: UploadFile = File(...)):
    contents = await file.read()
    return analyze_uploaded_file(contents, file.filename)


@router.post("/ingest/commit")
async def commit_file_endpoint(
    file: UploadFile = File(...), mapping_json: str = Form(...),
    db: Session = Depends(get_db), user: User = Depends(current_user)
):
    actor_name = _actor(user)
    contents = await file.read()
    try:
        mapping = json.loads(mapping_json)
    except json.JSONDecodeError:
        raise HTTPException(status_code=400, detail="mapping_json is not valid JSON")
    result = commit_imported_records(db, contents, file.filename, mapping, actor_name)
    refresh_everything(db)
    return result


@router.get("/ingest/history")
def get_ingest_history(db: Session = Depends(get_db)):
    docs = db.query(SourceDocument).order_by(SourceDocument.upload_date.desc()).all()
    return [{"id": d.id, "filename": d.filename, "file_type": d.file_type,
             "upload_date": d.upload_date.strftime("%Y-%m-%d %H:%M"), "uploaded_by": d.uploaded_by,
             "record_count": d.record_count, "parse_status": d.parse_status, "file_size_kb": d.file_size_kb}
            for d in docs]


# ---------------- MODULE 3: PORTFOLIO & DIGITAL TWIN ----------------
@router.get("/products")
def list_products(category: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(Product)
    if category:
        q = q.filter(Product.category == category)
    result = []
    for p in q.all():
        a = _latest(p)
        live = [f for f in p.findings if f.verification_status != "Auto-Resolved"]
        rec = (_summary(p).get("recyclability") or {})
        result.append({
            "id": p.id, "sku": p.sku, "name": p.name, "category": p.category, "brand": p.brand,
            "components_count": len(p.components), "fill_volume_ml": p.fill_volume_ml,
            "net_weight_g": p.net_weight_g, "is_refill_system": p.is_refill_system,
            "annual_sales_units": p.annual_sales_units,
            "circularity_score": a.circularity_score if a else 0.0,
            "indicative_grade": a.indicative_recyclass_grade if a else "N/A",
            "compliance_status": a.compliance_status if a else "Not Assessed",
            "carbon_gco2": a.carbon_footprint_gco2 if a else 0.0,
            "empty_space_pct": a.empty_space_ratio_pct if a else 0.0,
            "completeness_pct": a.completeness_pct if a else 0.0,
            "recyclability_pct": rec.get("performance_pct"),
            "ppwr_grade": rec.get("ppwr_grade"),
            "findings_count": len(live),
            "pending_findings": len([f for f in live if f.verification_status == "Pending"]),
        })
    return result


@router.get("/products/{product_id}")
def get_product_digital_twin(product_id: int, db: Session = Depends(get_db)):
    prod = db.query(Product).filter(Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")
    total_w = sum(c.weight_g or 0 for c in prod.components)
    comps = []
    for c in prod.components:
        fam = classify_material(c.material_type, c.sub_material)
        info = MATERIAL_FAMILIES[fam]
        f = min(max((c.evidence_pcr_percent or 0) / 100, 0), 1)
        comps.append({
            "id": c.id, "name": c.component_name, "role": c.component_role, "material_type": c.material_type,
            "sub_material": c.sub_material, "material_family": info["label"], "resin_code": info["ric"],
            "weight_g": c.weight_g, "erp_declared_weight_g": c.erp_declared_weight_g,
            "weight_share_pct": round((c.weight_g or 0) / total_w * 100, 1) if total_w else 0,
            "declared_pcr_percent": c.declared_pcr_percent, "evidence_pcr_percent": c.evidence_pcr_percent,
            "recyclability_designation": c.recyclability_designation,
            "contains_metal_or_disruptor": c.contains_metal_or_disruptor, "pump_type": c.pump_type,
            # Effective blended factor actually used in the calculation (not the stored default)
            "carbon_factor_kgco2_per_kg": round((1 - f) * info["ef_virgin"] + f * info["ef_recycled"], 3),
            "estimated_carbon_gco2": round(calculate_component_carbon(c.weight_g, c.material_type,
                                                                      c.evidence_pcr_percent, c.sub_material) * 1000, 2),
            "estimated_cost_eur": round(calculate_component_cost(c.weight_g, c.material_type,
                                                                 c.evidence_pcr_percent, c.sub_material), 4),
            "source_reference": c.source_reference,
            "supplier": {"id": c.supplier.id, "name": c.supplier.name, "code": c.supplier.code,
                         "verification_status": c.supplier.verification_status} if c.supplier else None,
        })
    a = _latest(prod)
    s = _summary(prod)
    findings = [{
        "id": f.id, "code": f.finding_code, "title": f.title, "type": f.finding_type, "severity": f.severity,
        "verification_status": f.verification_status, "difference": f.difference_val,
        "recommendation": f.recommendation, "root_cause": f.root_cause, "suggested_fix": f.suggested_fix,
        "financial_exposure": f.financial_exposure_est,
    } for f in prod.findings if f.verification_status != "Auto-Resolved"]
    return {
        "product": {
            "id": prod.id, "sku": prod.sku, "name": prod.name, "category": prod.category, "brand": prod.brand,
            "fill_volume_ml": prod.fill_volume_ml, "net_weight_g": prod.net_weight_g,
            "product_dimensions_mm": {"l": prod.product_length_mm, "w": prod.product_width_mm, "h": prod.product_height_mm},
            "pack_dimensions_mm": {"l": prod.pack_length_mm, "w": prod.pack_width_mm, "h": prod.pack_height_mm},
            "total_pack_weight_g": round(total_w, 1),
            "packaging_to_product_ratio": round(total_w / prod.net_weight_g, 3) if prod.net_weight_g else None,
            "is_refill_system": prod.is_refill_system, "annual_sales_units": prod.annual_sales_units,
            "empty_space": product_empty_space(prod),
        },
        "components": comps,
        "assessment": {
            "circularity_score": a.circularity_score if a else 0.0,
            "indicative_grade": a.indicative_recyclass_grade if a else "N/A",
            "declared_pcr_pct": a.declared_pcr_pct if a else 0.0,
            "verified_pcr_pct": a.verified_pcr_pct if a else 0.0,
            "carbon_footprint_gco2": a.carbon_footprint_gco2 if a else 0.0,
            "annual_carbon_tonnes": a.annual_carbon_tonnes if a else 0.0,
            "compliance_status": a.compliance_status if a else "Not Assessed",
            "potential_savings_eur": a.potential_savings_eur if a else 0.0,
            "completeness_pct": a.completeness_pct if a else 0.0,
            "recyclability": s.get("recyclability"),
            "breakdown": s.get("breakdown"),
            "completeness_checks": s.get("completeness_checks", []),
            "rightsizing": s.get("rightsizing"),
            "computed_at": s.get("computed_at"),
        },
        "findings": findings,
    }


@router.put("/products/{product_id}/components/{comp_id}")
def update_component_spec(product_id: int, comp_id: int, payload: Dict[str, Any],
                          db: Session = Depends(get_db), user: User = Depends(current_user)):
    actor_name = _actor(user)
    comp = db.query(PackagingComponent).filter(PackagingComponent.id == comp_id,
                                                PackagingComponent.product_id == product_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Component not found")

    before = {k: getattr(comp, k) for k in ("weight_g", "declared_pcr_percent", "evidence_pcr_percent",
                                            "material_type", "contains_metal_or_disruptor", "recyclability_designation")}
    a_before = _latest(comp.product)
    score_before = a_before.circularity_score if a_before else None

    def num(key, lo, hi):
        try:
            v = float(payload[key])
        except (TypeError, ValueError):
            raise HTTPException(status_code=422, detail=f"{key} must be a number")
        if not lo <= v <= hi:
            raise HTTPException(status_code=422, detail=f"{key} must be between {lo} and {hi}")
        return v

    if "weight_g" in payload:
        comp.weight_g = num("weight_g", 0.01, 100000)
    if "erp_declared_weight_g" in payload and payload["erp_declared_weight_g"] not in (None, ""):
        comp.erp_declared_weight_g = num("erp_declared_weight_g", 0.01, 100000)
    if "declared_pcr_percent" in payload:
        comp.declared_pcr_percent = num("declared_pcr_percent", 0, 100)
    if "evidence_pcr_percent" in payload:
        comp.evidence_pcr_percent = num("evidence_pcr_percent", 0, 100)
    if "material_type" in payload and str(payload["material_type"]).strip():
        comp.material_type = str(payload["material_type"]).strip()
    if "sub_material" in payload:
        comp.sub_material = str(payload["sub_material"]).strip() or None
    if "recyclability_designation" in payload:
        d = str(payload["recyclability_designation"])
        if d not in VALID_DESIGNATIONS:
            raise HTTPException(status_code=422, detail=f"recyclability_designation must be one of {sorted(VALID_DESIGNATIONS)}")
        comp.recyclability_designation = d
    if "contains_metal_or_disruptor" in payload:
        comp.contains_metal_or_disruptor = bool(payload["contains_metal_or_disruptor"])
        if not comp.contains_metal_or_disruptor and "recyclability_designation" not in payload \
                and comp.recyclability_designation == "Incompatible":
            comp.recyclability_designation = "Compatible"
        # A pump type naming a metal spring also marks a disruptor, so clearing the flag must clear it too
        if not comp.contains_metal_or_disruptor and "pump_type" not in payload \
                and comp.pump_type and "metal" in comp.pump_type.lower():
            comp.pump_type = "All-Polyolefin"
    if "pump_type" in payload:
        comp.pump_type = str(payload["pump_type"]) if payload["pump_type"] else None
    if (comp.evidence_pcr_percent or 0) > 100:
        raise HTTPException(status_code=422, detail="evidence_pcr_percent cannot exceed 100")

    after = {k: getattr(comp, k) for k in before}
    changed = {k: (before[k], after[k]) for k in before if before[k] != after[k]}
    db.add(AuditLog(
        actor_name=actor_name, action_type="COMPONENT_SPEC_MODIFIED", entity_type="PackagingComponent",
        entity_id=comp.id, field_name=", ".join(changed) or "no change",
        old_value="; ".join(f"{k}={v[0]}" for k, v in changed.items()),
        new_value="; ".join(f"{k}={v[1]}" for k, v in changed.items()),
        reason=payload.get("reason") or "Engineering spec harmonization",
        evidence_reference=payload.get("evidence") or "Manual User Edit"))
    db.commit()

    refresh_everything(db, product_id)
    db.refresh(comp.product)
    a = _latest(comp.product)
    return {"status": "success", "message": "Component updated and product re-assessed.",
            "changed_fields": list(changed),
            "circularity_before": score_before, "circularity_after": a.circularity_score if a else None,
            "compliance_status": a.compliance_status if a else None}


# ---------------- MODULE 4: DATA QUALITY ----------------
@router.get("/data-quality/findings")
def list_findings(severity: Optional[str] = None, status: Optional[str] = None,
                  finding_type: Optional[str] = None, product_id: Optional[int] = None,
                  include_resolved: bool = False, db: Session = Depends(get_db)):
    q = db.query(DataQualityFinding)
    if severity:
        q = q.filter(DataQualityFinding.severity == severity)
    if status:
        q = q.filter(DataQualityFinding.verification_status == status)
    elif not include_resolved:
        q = q.filter(DataQualityFinding.verification_status != "Auto-Resolved")
    if finding_type:
        q = q.filter(DataQualityFinding.finding_type == finding_type)
    if product_id:
        q = q.filter(DataQualityFinding.product_id == product_id)
    sev_rank = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
    findings = sorted(q.all(), key=lambda f: (f.verification_status != "Pending", sev_rank.get(f.severity, 4), f.id))

    live = db.query(DataQualityFinding).filter(DataQualityFinding.verification_status != "Auto-Resolved").all()
    metrics = benchmark_metrics(db)
    metrics.update({
        "total_active_findings": len(live),
        "pending_review_count": len([f for f in live if f.verification_status == "Pending"]),
        "auto_resolved_count": db.query(DataQualityFinding).filter(
            DataQualityFinding.verification_status == "Auto-Resolved").count(),
    })
    cards = [{
        "id": f.id, "product_id": f.product_id,
        "product_sku": f.product.sku if f.product else "N/A", "product_name": f.product.name if f.product else "N/A",
        "finding_code": f.finding_code, "title": f.title, "finding_type": f.finding_type, "severity": f.severity,
        "erp_value": f.erp_value, "supplier_value": f.supplier_value, "difference_val": f.difference_val,
        "confidence_score": f.confidence_score, "root_cause": f.root_cause,
        "technical_implication": f.technical_implication, "financial_exposure_est": f.financial_exposure_est,
        "recommendation": f.recommendation, "suggested_fix": f.suggested_fix,
        "verification_status": f.verification_status, "resolution_notes": f.resolution_notes,
        "reviewed_by": f.reviewed_by,
        "reviewed_at": f.reviewed_at.strftime("%Y-%m-%d %H:%M") if f.reviewed_at else None,
        "is_planted_error": f.is_planted_error,
    } for f in findings]
    return {"findings": cards, "ground_truth_metrics": metrics}


@router.post("/data-quality/findings/{finding_id}/review")
def review_finding_decision(finding_id: int, payload: Dict[str, Any], db: Session = Depends(get_db),
                            user: User = Depends(current_user)):
    finding = db.query(DataQualityFinding).filter(DataQualityFinding.id == finding_id).first()
    if not finding:
        raise HTTPException(status_code=404, detail="Finding not found")
    decision = payload.get("decision")
    reason = (payload.get("reason") or "").strip()
    if decision not in VALID_DECISIONS:
        raise HTTPException(status_code=422, detail=f"decision must be one of {sorted(VALID_DECISIONS)}")
    if len(reason) < 5:
        raise HTTPException(status_code=400, detail="A justification of at least 5 characters is required.")
    decision = DECISION_ALIASES.get(decision, decision)
    actor_name = _actor(user)
    old_status = finding.verification_status
    finding.verification_status = decision
    finding.resolution_notes = reason
    finding.reviewed_by = actor_name
    finding.reviewed_at = datetime.utcnow()
    db.add(AuditLog(actor_name=actor_name, action_type=f"FINDING_DECISION_{decision.upper().replace(' ', '_')}",
                    entity_type="DataQualityFinding", entity_id=finding.id, field_name="verification_status",
                    old_value=old_status, new_value=f"{decision}: {reason}", reason=reason,
                    evidence_reference=payload.get("evidence_reference", "Human Review Console")))
    db.commit()
    return {"status": "success", "message": f"Decision '{decision}' recorded in the audit trail."}


# ---------------- MODULE 5: PPWR ----------------
def _ppwr_cards(prod: Product):
    es = product_empty_space(prod)
    return assess_product_ppwr(prod, prod.components, es["empty_space_pct"], es.get("data_missing", False))


@router.get("/ppwr/assessment")
def get_ppwr_gap_assessment(product_id: Optional[int] = None, db: Session = Depends(get_db)):
    if product_id:
        prod = db.query(Product).filter(Product.id == product_id).first()
        if not prod:
            raise HTTPException(status_code=404, detail="Product not found")
        cards = _ppwr_cards(prod)
        return {"product": {"id": prod.id, "name": prod.name, "sku": prod.sku, "category": prod.category},
                "assessment_cards": cards, "overall_status": overall_status(cards),
                "ruleset": RULESET_VERSION, "pcr_target": pcr_target_for(prod, prod.components)}
    results = []
    for prod in db.query(Product).all():
        cards = _ppwr_cards(prod)
        get = lambda rid: next((c["status"] for c in cards if c["rule_id"] == rid), "N/A")
        results.append({
            "product_id": prod.id, "sku": prod.sku, "name": prod.name, "category": prod.category,
            "compliance_status": overall_status(cards),
            "art_6_status": get("PPWR-ART-06"), "art_7_status": get("PPWR-ART-07-PLASTIC"),
            "art_9_status": get("PPWR-ART-10-MIN"), "art_10_status": get("PPWR-ART-10-MIN"),
            "art_38_status": get("PPWR-ART-38-DOC"),
            "empty_space_pct": product_empty_space(prod)["empty_space_pct"],
        })
    return {"regulatory_framework": RULESET_VERSION, "versioned_requirements": PPWR_REQUIREMENTS,
            "rule_config": RULE_CONFIG, "portfolio_summary": results}


@router.get("/ppwr/timeline")
def get_compliance_timeline(db: Session = Depends(get_db)):
    """How many products meet the rules in force each year (2026–2040), before and after optimisation."""
    return compliance_timeline(db.query(Product).all())


# ---------------- MODULE 6: CIRCULARITY ----------------
@router.get("/circularity")
def get_circularity_intelligence(db: Session = Depends(get_db)):
    items = []
    grade_counts = {g: 0 for g in "ABCDEF"}
    for p in db.query(Product).all():
        a = _latest(p)
        s = _summary(p)
        grade = a.indicative_recyclass_grade if a else "F"
        grade_counts[grade] = grade_counts.get(grade, 0) + 1
        rec = s.get("recyclability") or {}
        weakest = rec.get("weakest_component")
        if not weakest and p.components:
            weakest = min(p.components, key=lambda c: c.evidence_pcr_percent or 0).component_name + " (lowest PCR)"
        items.append({
            "product_id": p.id, "sku": p.sku, "name": p.name, "category": p.category,
            "circularity_score": a.circularity_score if a else 0.0, "indicative_grade": grade,
            "weakest_component": weakest or "None", "is_refill": p.is_refill_system,
            "recyclability_pct": rec.get("performance_pct"), "ppwr_grade": rec.get("ppwr_grade"),
            "breakdown": s.get("breakdown", {}),
        })
    items.sort(key=lambda x: x["circularity_score"])
    return {
        "average_circularity": round(sum(i["circularity_score"] for i in items) / max(len(items), 1), 1),
        "grade_distribution": grade_counts, "products": items,
        "methodology": "MCI-inspired internal score: verified recycled content 30, design for recycling 40, "
                       "material efficiency 20, reuse 10. A sorting disruptor caps the grade at D. "
                       "Not an Ellen MacArthur Foundation certification.",
    }


# ---------------- MODULE 7: RECYCLABILITY ----------------
ALTERNATIVES = {
    "Metal Spring": ("Mono-material all-PP pump with plastic spring", "Pump suppliers offer metal-free polyolefin pumps; requalify dosage & leak tests", 0.02),
    "Carbon Black": ("Same polymer with NIR-detectable dark pigment", "Masterbatch change only; no tooling change", 0.002),
    "Non-separable Laminate": ("Mono-PE tube with EVOH barrier (≤5%)", "Requires barrier and shelf-life testing", 0.015),
    "Sorting Disruptor": ("Mono-material or separable design", "Engineering redesign required", 0.01),
}


@router.get("/recyclability")
def get_recyclability_module(db: Session = Depends(get_db)):
    cases = []
    for p in db.query(Product).all():
        comps = [component_dict(c) for c in p.components]
        base = calculate_recyclability_performance(comps)
        for c in p.components:
            if not (c.contains_metal_or_disruptor or c.recyclability_designation != "Compatible"):
                continue
            if c.contains_metal_or_disruptor:
                kind = describe_disruptor(c)["kind"]
            else:
                kind = "Sorting Disruptor"
            alt, feas, cost = ALTERNATIVES.get(kind, ALTERNATIVES["Sorting Disruptor"])
            if not c.contains_metal_or_disruptor and c.recyclability_designation == "Limited":
                alt, feas, cost = "Separable or mono-material version of this component", "Design review", 0.005
            fixed = [dict(x, contains_metal_or_disruptor=False, recyclability_designation="Compatible")
                     if x["id"] == c.id else x for x in comps]
            after = calculate_recyclability_performance(fixed)
            cases.append({
                "product_id": p.id, "sku": p.sku, "product_name": p.name, "component_id": c.id,
                "component_name": c.component_name, "current_material": c.material_type,
                "sub_material": c.sub_material, "disruptor_type": kind,
                "current_grade": f"{base['performance_pct']}% → Grade {base['ppwr_grade']}",
                "proposed_alternative": alt,
                "expected_grade_improvement": f"{base['performance_pct']}% → {after['performance_pct']}% "
                                              f"(Grade {base['ppwr_grade']} → {after['ppwr_grade']})",
                "recyclability_after_pct": after["performance_pct"],
                "supplier_feasibility": feas,
                "estimated_cost_delta": f"~+€{cost:.3f} / unit (indicative)",
            })
    cases.sort(key=lambda c: c["recyclability_after_pct"] - float(c["current_grade"].split("%")[0]), reverse=True)
    return {"total_disruptors_detected": len(cases), "cases": cases,
            "disclaimer": "Recyclability performance is a mass-weighted engineering estimate mapped to PPWR grade "
                          "bands, not an official design-for-recycling certificate."}


# ---------------- MODULE 8: RECYCLED CONTENT ----------------
@router.get("/recycled-content")
def get_recycled_content_module(db: Session = Depends(get_db)):
    results = []
    tw = td = tv = 0.0
    for p in db.query(Product).all():
        plastic = [c for c in p.components if is_plastic(c.material_type, c.sub_material)]
        if not plastic:
            continue
        w = sum(c.weight_g for c in plastic)
        d = sum(c.weight_g * (c.declared_pcr_percent or 0) / 100 for c in plastic)
        v = sum(c.weight_g * (c.evidence_pcr_percent or 0) / 100 for c in plastic)
        units = p.annual_sales_units or 0
        tw, td, tv = tw + w * units, td + d * units, tv + v * units
        dp, vp = round(d / w * 100, 1), round(v / w * 100, 1)
        target = pcr_target_for(p, p.components)
        results.append({
            "product_id": p.id, "sku": p.sku, "name": p.name, "plastic_weight_g": round(w, 1),
            "declared_pcr_pct": dp, "verified_pcr_pct": vp, "verification_gap_pct": round(dp - vp, 1),
            "target_2030_pct": target.get("target_2030"), "target_2040_pct": target.get("target_2040"),
            "target_basis": target.get("basis"),
            "gap_to_target_pct": round(max(0.0, (target.get("target_2030") or 0) - vp), 1),
            "chain_of_custody_status": "Verified" if dp - vp <= 0.05 and vp > 0 else
            ("Unverified Claim" if dp - vp > 0.05 else "Virgin Only"),
        })
    dpp = round(td / tw * 100, 1) if tw else 0.0
    vpp = round(tv / tw * 100, 1) if tw else 0.0
    return {"portfolio_declared_pcr_pct": dpp, "portfolio_verified_pcr_pct": vpp,
            "unverified_claim_gap_pct": round(dpp - vpp, 1), "products": results,
            "basis": "Portfolio figures are mass-weighted by annual units."}


# ---------------- MODULE 9: MINIMISATION ----------------
@router.get("/minimization")
def get_minimization_module(db: Session = Depends(get_db)):
    target = RULE_CONFIG["empty_space_internal_target_pct"]
    legal = RULE_CONFIG["empty_space_legal_max_pct"]
    items = []
    for p in db.query(Product).all():
        es = product_empty_space(p)
        rs = estimate_rightsizing(p)
        exceeds = (not es.get("data_missing")) and es["empty_space_pct"] > target
        items.append({
            "product_id": p.id, "sku": p.sku, "name": p.name, "category": p.category,
            "product_dimensions_mm": f"{p.product_length_mm:g} x {p.product_width_mm:g} x {p.product_height_mm:g}",
            "pack_dimensions_mm": f"{p.pack_length_mm:g} x {p.pack_width_mm:g} x {p.pack_height_mm:g}",
            "product_vol_cm3": es["product_vol_cm3"], "pack_vol_cm3": es["pack_vol_cm3"],
            "empty_space_pct": es["empty_space_pct"], "data_missing": es.get("data_missing", False),
            "exceeds_ppwr_ceiling": exceeds, "exceeds_legal_max": (not es.get("data_missing")) and es["empty_space_pct"] > legal,
            "potential_vol_reduction_pct": rs.get("pack_volume_reduction_pct", 0.0) if exceeds else 0.0,
            "rightsized_dims_mm": rs.get("target_dims_mm") if exceeds else None,
            "rightsized_empty_pct": rs.get("new_empty_pct") if exceeds else None,
            "annual_board_saving_eur": round((rs.get("material_saved_eur_per_unit") or 0) * (p.annual_sales_units or 0), 0)
            if exceeds else 0.0,
        })
    items.sort(key=lambda x: x["empty_space_pct"], reverse=True)
    return {"ceiling_threshold_pct": target, "legal_max_pct": legal,
            "non_compliant_count": len([i for i in items if i["exceeds_ppwr_ceiling"]]),
            "legal_breach_count": len([i for i in items if i["exceeds_legal_max"]]), "items": items}


# ---------------- MODULE 10: CARBON ----------------
@router.get("/carbon")
def get_carbon_intelligence(db: Session = Depends(get_db)):
    results = []
    material_t: Dict[str, float] = {}
    for p in db.query(Product).all():
        a = _latest(p)
        units = p.annual_sales_units or 0
        for c in p.components:
            label = MATERIAL_FAMILIES[classify_material(c.material_type, c.sub_material)]["label"]
            material_t[label] = material_t.get(label, 0.0) + calculate_component_carbon(
                c.weight_g, c.material_type, c.evidence_pcr_percent, c.sub_material) * units / 1000.0
        opt = optimize_product(p)
        base_kg, new_kg = opt["baseline"]["carbon_kgco2"], opt["modified"]["carbon_kgco2"]
        saving_t = round(max(0.0, base_kg - new_kg) * units / 1000.0, 2)
        annual_t = a.annual_carbon_tonnes if a else round(base_kg * units / 1000, 2)
        results.append({
            "product_id": p.id, "sku": p.sku, "name": p.name,
            "carbon_per_pack_gco2": a.carbon_footprint_gco2 if a else round(base_kg * 1000, 1),
            "annual_sales_units": units, "annual_carbon_tonnes": annual_t,
            "potential_saving_tonnes": saving_t,
            "potential_saving_pct": round(saving_t / annual_t * 100, 1) if annual_t else 0.0,
            "saving_levers": [s["label"] for s in opt["steps"]],
        })
    total = round(sum(r["annual_carbon_tonnes"] for r in results), 1)
    saving = round(sum(r["potential_saving_tonnes"] for r in results), 1)
    return {
        "total_annual_tonnes_co2e": total, "potential_annual_savings_tonnes": saving,
        "potential_annual_savings_pct": round(saving / total * 100, 1) if total else 0.0,
        "material_breakdown": [{"material": m, "tonnes_co2e": round(t, 2)}
                               for m, t in sorted(material_t.items(), key=lambda x: x[1], reverse=True)],
        "products": results,
        "disclaimer": "Cradle-to-gate packaging material emissions using indicative factors per kg. Savings come from "
                      "the PACKIQ optimiser (PCR to Art. 7 target, disruptor removal, right-sizing). Not a full LCA.",
    }


# ---------------- MODULE 11: SUPPLIERS ----------------
@router.get("/suppliers")
def get_suppliers_center(db: Session = Depends(get_db)):
    result = []
    for s in db.query(Supplier).all():
        certs = []
        for c in s.certificates:
            st = certificate_state(c)
            certs.append({"id": c.id, "type": c.cert_type, "number": c.cert_number, "issuing_body": c.issuing_body,
                          "expiry_date": c.expiry_date, "status": "Expired" if st["state"] == "Expired" else
                          ("Expiring" if st["state"] == "Expiring" else c.status),
                          "days_left": st["days_left"], "scope": c.scope})
        cs = supplier_cert_summary(s)
        result.append({
            "id": s.id, "name": s.name, "code": s.code, "contact_name": s.contact_name, "email": s.email,
            "country": s.country, "risk_tier": s.risk_tier, "overall_score": s.overall_score,
            "verification_status": s.verification_status, "notes": s.notes, "certificates": certs,
            "valid_certificates": len(cs["valid"]),
            "verification_conflict": s.verification_status == "Verified" and not cs["valid"],
            "supplied_components": [{"id": c.id, "name": c.component_name, "product_sku": c.product.sku,
                                     "material": c.material_type} for c in s.components],
        })
    return result


@router.post("/suppliers/{supplier_id}/verify")
def update_supplier_verification(supplier_id: int, payload: Dict[str, Any],
                                 db: Session = Depends(get_db), user: User = Depends(current_user)):
    actor_name = _actor(user)
    supp = db.query(Supplier).filter(Supplier.id == supplier_id).first()
    if not supp:
        raise HTTPException(status_code=404, detail="Supplier not found")
    new_status = payload.get("verification_status", supp.verification_status)
    if new_status not in VALID_SUPPLIER_STATUS:
        raise HTTPException(status_code=422, detail=f"verification_status must be one of {sorted(VALID_SUPPLIER_STATUS)}")
    warning = None
    if new_status == "Verified" and not supplier_cert_summary(supp)["valid"]:
        warning = "Supplier has no valid certificate on file; verification is recorded but evidence is missing."
    old = supp.verification_status
    supp.verification_status = new_status
    db.add(AuditLog(actor_name=actor_name, action_type="SUPPLIER_VERIFICATION_STATUS_CHANGED",
                    entity_type="Supplier", entity_id=supp.id, field_name="verification_status",
                    old_value=old, new_value=new_status,
                    reason=payload.get("reason", "Supplier audit evidence review"),
                    evidence_reference=payload.get("evidence", "Supplier Quality Portal")))
    db.commit()
    return {"status": "success", "message": f"Supplier verification status updated to '{new_status}'.", "warning": warning}


# ---------------- MODULE 12: REFILL & REUSE ----------------
REFILL_ASSUMPTIONS = {
    "durable_mass_factor": 1.5,   # durable container is 1.5× the single-use primary container mass
    "refill_mass_factor": 0.30,   # refill pouch / pod is 30% of the single-use container mass
    "refill_material": "LDPE",    # mono-material refill pouch
    "cycles": 10,
}


@router.get("/refill-reuse")
def get_refill_reuse_evaluation(db: Session = Depends(get_db)):
    A = REFILL_ASSUMPTIONS
    systems = []
    for p in db.query(Product).all():
        primaries = [c for c in p.components if (c.component_role or "Primary") == "Primary"]
        if not primaries:
            continue
        container = max(primaries, key=lambda c: c.weight_g or 0)
        single_c = sum(calculate_component_carbon(c.weight_g, c.material_type, c.evidence_pcr_percent, c.sub_material)
                       for c in p.components)
        cont_c = calculate_component_carbon(container.weight_g, container.material_type,
                                            container.evidence_pcr_percent, container.sub_material)
        rest_c = single_c - cont_c
        durable_c = cont_c * A["durable_mass_factor"] + rest_c
        refill_c = calculate_component_carbon(container.weight_g * A["refill_mass_factor"], A["refill_material"], 0)
        n = A["cycles"]
        single_total = single_c * n
        refill_total = durable_c + refill_c * (n - 1)
        single_mass = sum(c.weight_g or 0 for c in p.components) * n
        refill_mass = (sum(c.weight_g or 0 for c in p.components) - container.weight_g
                       + container.weight_g * A["durable_mass_factor"]) + container.weight_g * A["refill_mass_factor"] * (n - 1)
        # Smallest n where durable + (n-1) refills < n single-use packs
        if single_c > refill_c:
            be = max(1, int((durable_c - refill_c) / (single_c - refill_c)) + 1)
        else:
            be = None
        systems.append({
            "product_id": p.id, "sku": p.sku, "name": p.name, "is_current_refill": p.is_refill_system,
            "refill_type": "Durable container + mono-material refill pouch",
            "container_component": container.component_name,
            "break_even_cycles": be if be is not None else "Never",
            "material_reduction_10_cycles_pct": round((single_mass - refill_mass) / single_mass * 100, 1) if single_mass else 0,
            "estimated_co2e_reduction_pct": round((single_total - refill_total) / single_total * 100, 1) if single_total else 0,
            "consumer_convenience_rating": "In market" if p.is_refill_system else "Feasible — requires refill format launch",
        })
    return {"active_refill_products_count": len([s for s in systems if s["is_current_refill"]]),
            "systems": systems, "assumptions": A}


# ---------------- MODULE 14: WHAT-IF SIMULATOR & OPTIMISER ----------------
def _spec(prod: Product) -> Dict[str, Any]:
    es = product_empty_space(prod)
    return {"components": [component_dict(c) for c in prod.components],
            "empty_space_pct": es["empty_space_pct"], "is_refill": prod.is_refill_system}


@router.post("/simulator/evaluate")
def run_simulation(payload: Dict[str, Any], db: Session = Depends(get_db)):
    prod = db.query(Product).filter(Product.id == payload.get("product_id")).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")
    changes = payload.get("changes", {}) or {}
    if "empty_space_pct" in changes:
        try:
            changes["empty_space_pct"] = min(max(float(changes["empty_space_pct"]), 0.0), 99.0)
        except (TypeError, ValueError):
            raise HTTPException(status_code=422, detail="empty_space_pct must be a number")
    return simulate_engineering_change(_spec(prod), changes)


@router.post("/simulator/optimize")
def run_optimizer(payload: Dict[str, Any], db: Session = Depends(get_db)):
    """Finds the set of engineering levers that reaches PPWR 2030 readiness and reports each lever's effect."""
    prod = db.query(Product).filter(Product.id == payload.get("product_id")).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")
    return optimize_product(prod)


@router.post("/simulator/save")
def save_scenario(payload: Dict[str, Any], db: Session = Depends(get_db), user: User = Depends(current_user)):
    if not db.query(Product).filter(Product.id == payload.get("product_id")).first():
        raise HTTPException(status_code=404, detail="Product not found")
    d = payload.get("deltas", {}) or {}
    scenario = EngineeringScenario(
        product_id=payload.get("product_id"),
        scenario_name=(payload.get("scenario_name") or "Optimization Scenario")[:255],
        created_by=_actor(user),
        baseline_params=payload.get("baseline"), modified_params=payload.get("modified"),
        delta_circularity=d.get("delta_circularity", 0.0), delta_carbon_pct=d.get("delta_carbon_pct", 0.0),
        delta_weight_g=d.get("delta_weight_g", 0.0), delta_cost_pct=d.get("delta_cost_pct", 0.0),
        notes=payload.get("notes"))
    db.add(scenario)
    db.add(AuditLog(actor_name=scenario.created_by, action_type="SCENARIO_SAVED", entity_type="Scenario",
                    entity_id=payload.get("product_id"), new_value=scenario.scenario_name,
                    reason="What-if scenario saved for design review"))
    db.commit()
    return {"status": "success", "scenario_id": scenario.id}


@router.get("/simulator/scenarios")
def list_scenarios(product_id: Optional[int] = None, db: Session = Depends(get_db)):
    q = db.query(EngineeringScenario)
    if product_id:
        q = q.filter(EngineeringScenario.product_id == product_id)
    return [{"id": s.id, "product_id": s.product_id, "scenario_name": s.scenario_name, "created_by": s.created_by,
             "delta_circularity": s.delta_circularity, "delta_carbon_pct": s.delta_carbon_pct,
             "delta_weight_g": s.delta_weight_g, "delta_cost_pct": s.delta_cost_pct, "notes": s.notes,
             "created_at": s.created_at.strftime("%Y-%m-%d %H:%M") if s.created_at else None}
            for s in q.order_by(EngineeringScenario.created_at.desc()).limit(50).all()]


# ---------------- TECHNICAL DOSSIER EXPORT ----------------
@router.get("/products/{product_id}/dossier")
def export_technical_dossier(product_id: int, db: Session = Depends(get_db)):
    """Machine-readable technical documentation pack for one product (BOM, calculations, evidence, audit trail)."""
    prod = db.query(Product).filter(Product.id == product_id).first()
    if not prod:
        raise HTTPException(status_code=404, detail="Product not found")
    twin = get_product_digital_twin(product_id, db)
    cards = _ppwr_cards(prod)
    supplier_ids = {c.supplier_id for c in prod.components if c.supplier_id}
    comp_ids = [c.id for c in prod.components]
    audit = db.query(AuditLog).filter(
        ((AuditLog.entity_type == "PackagingComponent") & (AuditLog.entity_id.in_(comp_ids or [-1]))) |
        ((AuditLog.entity_type == "Product") & (AuditLog.entity_id == product_id))
    ).order_by(AuditLog.timestamp.desc()).limit(200).all()
    suppliers = []
    for s in db.query(Supplier).filter(Supplier.id.in_(supplier_ids or [-1])).all():
        suppliers.append({"name": s.name, "code": s.code, "country": s.country,
                          "verification_status": s.verification_status,
                          "certificates": [{"type": c.cert_type, "number": c.cert_number, "issuing_body": c.issuing_body,
                                            "expiry_date": c.expiry_date, "state": certificate_state(c)["state"]}
                                           for c in s.certificates]})
    return {
        "dossier_version": "1.0", "generated_at": datetime.utcnow().isoformat(timespec="seconds") + "Z",
        "ruleset": RULESET_VERSION, "product": twin["product"], "bill_of_materials": twin["components"],
        "assessment": twin["assessment"], "ppwr_requirements": cards, "overall_status": overall_status(cards),
        "open_findings": twin["findings"], "suppliers": suppliers,
        "audit_trail": [{"timestamp": l.timestamp.strftime("%Y-%m-%d %H:%M:%S"), "actor": l.actor_name,
                         "action": l.action_type, "field": l.field_name, "old": l.old_value, "new": l.new_value,
                         "reason": l.reason} for l in audit],
        "disclaimer": "Internal engineering assessment prepared to support technical documentation. "
                      "Not legal advice or an accredited conformity assessment.",
    }


# ---------------- ALERTS (notification bell) ----------------
@router.get("/alerts")
def get_alerts(db: Session = Depends(get_db)):
    alerts = []
    for c in db.query(Certificate).all():
        st = certificate_state(c)
        if st["state"] == "Expired":
            alerts.append({"level": "critical", "title": f"{c.cert_type} expired — {c.supplier.name}",
                           "detail": f"Expired {c.expiry_date} ({-st['days_left']} days ago)", "tab": "suppliers"})
        elif st["state"] == "Expiring":
            alerts.append({"level": "warning", "title": f"{c.cert_type} expiring — {c.supplier.name}",
                           "detail": f"Expires {c.expiry_date} (in {st['days_left']} days)", "tab": "suppliers"})
    for s in db.query(Supplier).all():
        if s.verification_status == "Verified" and not supplier_cert_summary(s)["valid"]:
            alerts.append({"level": "warning", "title": f"{s.name} marked Verified without valid certificate",
                           "detail": "Verification status is not backed by evidence", "tab": "suppliers"})
    crit = db.query(DataQualityFinding).filter(DataQualityFinding.severity == "Critical",
                                               DataQualityFinding.verification_status == "Pending").count()
    if crit:
        alerts.append({"level": "critical", "title": f"{crit} critical finding(s) awaiting review",
                       "detail": "Open the Data Quality Engine", "tab": "data-quality"})
    for p in db.query(Product).all():
        a = _latest(p)
        if a and a.completeness_pct < 60:
            alerts.append({"level": "info", "title": f"{p.sku}: data {a.completeness_pct:.0f}% complete",
                           "detail": "Assessment confidence is low until missing fields are filled", "tab": "digital-twin",
                           "product_id": p.id})
    order = {"critical": 0, "warning": 1, "info": 2}
    alerts.sort(key=lambda x: order[x["level"]])
    return {"count": len(alerts), "alerts": alerts}


# ---------------- MODULE 16: ROADMAP ----------------
@router.get("/roadmap")
def get_roadmap_actions(year: Optional[int] = None, db: Session = Depends(get_db)):
    q = db.query(RoadmapAction)
    if year:
        q = q.filter(RoadmapAction.target_year == year)
    return [{"id": a.id, "target_year": a.target_year, "priority": a.priority, "product_id": a.product_id,
             "product_sku": a.product.sku if a.product else None, "product_name": a.product.name if a.product else None,
             "title": a.title, "description": a.description, "responsible_owner": a.responsible_owner,
             "target_date": a.target_date, "estimated_cost_eur": a.estimated_cost_eur,
             "expected_impact": a.expected_impact, "dependencies": a.dependencies, "status": a.status}
            for a in q.order_by(RoadmapAction.target_year.asc(), RoadmapAction.priority.asc()).all()]


@router.post("/roadmap/actions")
def create_roadmap_action(payload: Dict[str, Any], db: Session = Depends(get_db)):
    title = (payload.get("title") or "").strip()
    if not title:
        raise HTTPException(status_code=422, detail="title is required")
    try:
        year = int(payload.get("target_year", 2026))
    except (TypeError, ValueError):
        raise HTTPException(status_code=422, detail="target_year must be a year")
    if not 2024 <= year <= 2045:
        raise HTTPException(status_code=422, detail="target_year must be between 2024 and 2045")
    action = RoadmapAction(
        target_year=year, priority=payload.get("priority", "P2-High"), product_id=payload.get("product_id") or None,
        title=title, description=payload.get("description"),
        responsible_owner=payload.get("responsible_owner", "Packaging Lead"),
        target_date=payload.get("target_date", f"{year}-Q4"),
        estimated_cost_eur=float(payload.get("estimated_cost_eur") or 0),
        expected_impact=payload.get("expected_impact"), dependencies=payload.get("dependencies"),
        status=payload.get("status", "Not Started"))
    db.add(action)
    db.commit()
    return {"status": "success", "action_id": action.id}


# ---------------- MODULE 17: AUDIT ----------------
@router.get("/audit-logs")
def get_audit_trail(db: Session = Depends(get_db)):
    return [{"id": l.id, "timestamp": l.timestamp.strftime("%Y-%m-%d %H:%M:%S"), "actor_name": l.actor_name,
             "action_type": l.action_type, "entity_type": l.entity_type, "entity_id": l.entity_id,
             "field_name": l.field_name, "old_value": l.old_value, "new_value": l.new_value, "reason": l.reason,
             "evidence_reference": l.evidence_reference}
            for l in db.query(AuditLog).order_by(AuditLog.timestamp.desc()).limit(200).all()]


# ---------------- AI ASSISTANT ----------------
@router.post("/assistant/chat")
def chat_with_assistant(payload: Dict[str, Any], db: Session = Depends(get_db)):
    query = (payload.get("query") or "").strip()
    if not query:
        raise HTTPException(status_code=400, detail="query is required")
    return query_ai_assistant(db, query, payload.get("product_id"))


# ---------------- VISION AI ----------------
@router.get("/vision/presets")
def get_vision_presets():
    return [{"id": p["id"], "name": p["name"], "brand": p["brand"], "category": p["category"],
             "fill_volume_ml": p["fill_volume_ml"], "barcode": p["barcode"], "component_count": len(p["components"])}
            for p in PRESET_PRODUCTS]


@router.post("/vision/analyze")
async def analyze_vision_endpoint(
    files: Optional[List[UploadFile]] = File(None), image_views: Optional[str] = Form(None),
    product_name: Optional[str] = Form(None), brand: Optional[str] = Form(None),
    variant: Optional[str] = Form(None), barcode: Optional[str] = Form(None),
    fill_volume_ml: Optional[float] = Form(None), category: Optional[str] = Form(None),
    manual_specs_json: Optional[str] = Form(None), db: Session = Depends(get_db),
    user: User = Depends(current_user)
):
    view_types = []
    if image_views:
        try:
            view_types = json.loads(image_views)
        except json.JSONDecodeError:
            view_types = []
    images_payload = []
    for idx, file in enumerate(files or []):
        content = await file.read()
        if len(content) > 15 * 1024 * 1024:
            raise HTTPException(status_code=413, detail=f"{file.filename} exceeds 15 MB")
        images_payload.append({"filename": file.filename, "bytes": content,
                               "view_type": view_types[idx] if idx < len(view_types) else "front"})
    manual_specs = None
    if manual_specs_json:
        try:
            manual_specs = json.loads(manual_specs_json)
        except json.JSONDecodeError:
            manual_specs = None
    return analyze_vision_packaging(db=db, images=images_payload, product_name=product_name, brand=brand,
                                    variant=variant, barcode=barcode, fill_volume_ml=fill_volume_ml,
                                    category=category, manual_specs=manual_specs, actor_name=_actor(user))


@router.post("/vision/simulate")
def simulate_vision_endpoint(payload: Dict[str, Any]):
    return simulate_vision_changes(payload)


# ---------------- RULE SETTINGS ----------------
from ..services.ppwr_rules import get_rule_settings, update_rule_settings, reset_rule_settings


@router.get("/settings/rules")
def read_rule_settings():
    return get_rule_settings()


@router.put("/settings/rules")
def write_rule_settings(payload: Dict[str, Any], db: Session = Depends(get_db), user: User = Depends(current_user)):
    try:
        before = get_rule_settings()["values"]
        result = update_rule_settings(payload.get("values", {}))
    except (ValueError, TypeError) as e:
        raise HTTPException(status_code=422, detail=str(e))
    changed = {k: (before[k], v) for k, v in result["values"].items() if before.get(k) != v}
    db.add(AuditLog(actor_name=_actor(user), action_type="RULESET_UPDATED",
                    entity_type="Ruleset", entity_id=0, field_name=", ".join(changed) or "no change",
                    old_value=json.dumps({k: v[0] for k, v in changed.items()}),
                    new_value=json.dumps({k: v[1] for k, v in changed.items()}),
                    reason=payload.get("reason") or "Threshold update"))
    db.commit()
    refresh_everything(db)
    result["products_recalculated"] = db.query(Product).count()
    return result


@router.post("/settings/rules/reset")
def reset_rules(db: Session = Depends(get_db), user: User = Depends(current_user)):
    result = reset_rule_settings()
    db.add(AuditLog(actor_name=_actor(user), action_type="RULESET_RESET", entity_type="Ruleset", entity_id=0,
                    reason="Reset thresholds to PPWR defaults"))
    db.commit()
    refresh_everything(db)
    return result
