"""
PACKIQ AI - Eco-design Optimiser & Compliance Timeline

optimize_product: applies engineering levers one at a time (cumulative) and reports the measured effect
of each lever on circularity, recyclability grade, carbon, weight and material cost:
  1. disruptor  — replace disruptor-carrying components with metal-free mono-material equivalents
  2. pcr        — raise verified PCR in plastic components to the applicable PPWR Art. 7 2030 target
  3. rightsize  — resize the outer pack to product + clearance and reduce board mass accordingly

compliance_timeline: counts products meeting every rule in force in each year 2026–2040,
for the current design and for the optimised design.
"""
from typing import Dict, Any, List, Optional
from .calculator import (
    simulate_engineering_change, calculate_recyclability_performance, classify_material, is_plastic,
)
from .ppwr_rules import pcr_target_for, RULE_CONFIG
from .evidence import supplier_cert_summary

YEARS = list(range(2026, 2041))


def _spec(p) -> Dict[str, Any]:
    from .assessment_engine import component_dict, product_empty_space
    es = product_empty_space(p)
    return {"components": [component_dict(c) for c in p.components],
            "empty_space_pct": es["empty_space_pct"], "is_refill": bool(p.is_refill_system),
            "data_missing": es.get("data_missing", False)}


def _lever_disruptor(p, comps: List[Dict[str, Any]]):
    changed = []
    for c in comps:
        if c["contains_metal_or_disruptor"]:
            c["contains_metal_or_disruptor"] = False
            c["recyclability_designation"] = "Compatible"
            if classify_material(c["material_type"], c["sub_material"]) == "MULTI":
                c["material_type"], c["sub_material"] = "HDPE", "Mono-PE with EVOH barrier"
            changed.append(c["name"])
    return changed


def _lever_pcr(p, comps: List[Dict[str, Any]]):
    target = pcr_target_for(p, p.components)
    if not target.get("applies"):
        return []
    t = target["target_2030"]
    changed = []
    for c in comps:
        if is_plastic(c["material_type"], c["sub_material"]) and c["evidence_pcr_percent"] < t:
            c["evidence_pcr_percent"] = t
            c["declared_pcr_percent"] = max(c["declared_pcr_percent"], t)
            changed.append(c["name"])
    return changed


def optimize_product(p, only: Optional[List[str]] = None) -> Dict[str, Any]:
    from .assessment_engine import estimate_rightsizing
    base = _spec(p)
    comps = [dict(c) for c in base["components"]]
    empty = base["empty_space_pct"]
    steps = []
    levers = only or ["disruptor", "pcr", "rightsize"]

    def snapshot():
        return simulate_engineering_change(base, {
            "component_overrides": {str(c["id"]): {k: c[k] for k in (
                "material_type", "sub_material", "weight_g", "evidence_pcr_percent", "declared_pcr_percent",
                "recyclability_designation", "contains_metal_or_disruptor")} for c in comps},
            "empty_space_pct": empty,
        })

    prev = snapshot()
    for lever in levers:
        label, detail = None, None
        if lever == "disruptor":
            names = _lever_disruptor(p, comps)
            if names:
                label = "Replace sorting disruptors with mono-material parts"
                detail = ", ".join(names)
        elif lever == "pcr":
            names = _lever_pcr(p, comps)
            if names:
                t = pcr_target_for(p, p.components)["target_2030"]
                label = f"Raise verified PCR to {t:.0f}% (Art. 7 target)"
                detail = ", ".join(names)
        elif lever == "rightsize":
            rs = estimate_rightsizing(p)
            if rs.get("applicable") and empty > RULE_CONFIG["empty_space_internal_target_pct"]:
                sec_ids = {c.id for c in p.components if (c.component_role or "").lower() in ("secondary", "tertiary")}
                cur_w = rs["secondary_weight_g"]
                saving_frac = rs["material_saved_g_per_unit"] / cur_w if cur_w else 0.0
                for c in comps:
                    if c["id"] in sec_ids:
                        c["weight_g"] = round(c["weight_g"] * (1 - saving_frac), 2)
                empty = rs["new_empty_pct"]
                td = rs["target_dims_mm"]
                label = "Right-size outer pack"
                detail = f"{td['l']:g}×{td['w']:g}×{td['h']:g} mm → {empty:.1f}% empty space"
        if label:
            cur = snapshot()
            steps.append({
                "lever": lever, "label": label, "detail": detail,
                "delta_circularity": round(cur["modified"]["circularity_score"] - prev["modified"]["circularity_score"], 1),
                "delta_carbon_g": round((cur["modified"]["carbon_kgco2"] - prev["modified"]["carbon_kgco2"]) * 1000, 1),
                "delta_cost_eur": round(cur["modified"]["material_cost_eur"] - prev["modified"]["material_cost_eur"], 4),
                "recyclability_after_pct": cur["modified"]["recyclability_performance_pct"],
                "grade_after": cur["modified"]["indicative_grade"],
            })
            prev = cur

    result = prev
    result["steps"] = steps
    result["product"] = {"id": p.id, "sku": p.sku, "name": p.name}
    result["ppwr_2030_ready_after"] = _meets_year(p, comps, empty, 2030, base["data_missing"])
    result["ppwr_2030_ready_before"] = _meets_year(p, base["components"], base["empty_space_pct"], 2030, base["data_missing"])
    result["optimized_overrides"] = {str(c["id"]): c for c in comps}
    result["optimized_empty_space_pct"] = empty
    return result


def _meets_year(p, comps: List[Dict[str, Any]], empty_pct: float, year: int, data_missing: bool) -> bool:
    """True when the design satisfies every modelled PPWR rule in force in `year`."""
    # Technical documentation (2026): every component linked to a supplier with a valid certificate
    if year >= 2026:
        for c in p.components:
            if not c.supplier or not supplier_cert_summary(c.supplier)["valid"]:
                return False
    if year >= 2030:
        rec = calculate_recyclability_performance(comps)
        allowed = ("A", "B") if year >= 2038 else ("A", "B", "C")
        if rec["ppwr_grade"] not in allowed:
            return False
        target = pcr_target_for(p, p.components)
        if target.get("applies"):
            plastic = [c for c in comps if is_plastic(c["material_type"], c["sub_material"])]
            w = sum(c["weight_g"] for c in plastic)
            v = sum(c["weight_g"] * c["evidence_pcr_percent"] / 100 for c in plastic)
            t = target["target_2040"] if year >= 2040 else target["target_2030"]
            if w and v / w * 100 + 1e-6 < t:
                return False
        if data_missing or empty_pct > RULE_CONFIG["empty_space_legal_max_pct"]:
            return False
    return True


def compliance_timeline(products) -> Dict[str, Any]:
    rows = []
    cache = {}
    for p in products:
        base = _spec(p)
        opt = optimize_product(p)
        opt_comps = list(opt["optimized_overrides"].values())
        cache[p.id] = (base, opt_comps, opt["optimized_empty_space_pct"])
    for y in YEARS:
        cur = sum(1 for p in products if _meets_year(p, cache[p.id][0]["components"], cache[p.id][0]["empty_space_pct"],
                                                       y, cache[p.id][0]["data_missing"]))
        opt = sum(1 for p in products if _meets_year(p, cache[p.id][1], cache[p.id][2], y, cache[p.id][0]["data_missing"]))
        rows.append({"year": y, "current_design": cur, "optimized_design": opt, "total": len(products)})
    milestones = [
        {"year": 2026, "label": "PPWR applies · technical documentation"},
        {"year": 2030, "label": "Recyclability grade A–C · recycled content · 50% empty space"},
        {"year": 2038, "label": "Grade C no longer allowed"},
        {"year": 2040, "label": "Higher recycled-content targets"},
    ]
    return {"years": rows, "milestones": milestones,
            "note": "Optimised design applies disruptor removal, PCR to target and right-sizing. "
                    "Supplier evidence gaps are not fixed by design changes and still block readiness."}
