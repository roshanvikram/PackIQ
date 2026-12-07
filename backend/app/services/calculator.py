"""
PACKIQ AI - Calculation Engine
Circularity, Recyclability, Recycled Content, Minimization, Carbon, Cost and Refill Feasibility.

All factors below are indicative, documented defaults (cradle-to-gate, per kg of material).
They are deliberately kept in one place so they can be audited and replaced with
supplier- or database-specific values.
"""
import re
from typing import Dict, Any, List, Optional

# ---------------------------------------------------------------------------
# Material families
#   ef_*   : kg CO2e per kg material (cradle-to-gate, indicative)
#   cost_* : EUR per kg material (indicative 2025 resin / substrate market levels)
# ---------------------------------------------------------------------------
MATERIAL_FAMILIES: Dict[str, Dict[str, Any]] = {
    "PET":        {"label": "PET",            "ric": "1 - PET",   "plastic": True,  "ef_virgin": 2.35, "ef_recycled": 0.72, "cost_virgin": 1.45, "cost_recycled": 1.75},
    "HDPE":       {"label": "HDPE",           "ric": "2 - HDPE",  "plastic": True,  "ef_virgin": 2.10, "ef_recycled": 0.85, "cost_virgin": 1.55, "cost_recycled": 1.70},
    "LDPE":       {"label": "LDPE",           "ric": "4 - LDPE",  "plastic": True,  "ef_virgin": 2.20, "ef_recycled": 0.90, "cost_virgin": 1.60, "cost_recycled": 1.60},
    "PP":         {"label": "PP",             "ric": "5 - PP",    "plastic": True,  "ef_virgin": 2.05, "ef_recycled": 0.90, "cost_virgin": 1.50, "cost_recycled": 1.65},
    "PS":         {"label": "PS",             "ric": "6 - PS",    "plastic": True,  "ef_virgin": 3.40, "ef_recycled": 1.20, "cost_virgin": 1.70, "cost_recycled": 1.70},
    "GLASS":      {"label": "Glass",          "ric": "70 - GL",   "plastic": False, "ef_virgin": 0.82, "ef_recycled": 0.45, "cost_virgin": 0.45, "cost_recycled": 0.40},
    "PAPER":      {"label": "Paperboard",     "ric": "21 - PAP",  "plastic": False, "ef_virgin": 0.95, "ef_recycled": 0.55, "cost_virgin": 1.10, "cost_recycled": 0.85},
    "ALUMINIUM":  {"label": "Aluminium",      "ric": "41 - ALU",  "plastic": False, "ef_virgin": 8.20, "ef_recycled": 1.20, "cost_virgin": 3.80, "cost_recycled": 3.20},
    "STEEL":      {"label": "Steel",          "ric": "40 - FE",   "plastic": False, "ef_virgin": 2.80, "ef_recycled": 0.90, "cost_virgin": 2.20, "cost_recycled": 2.00},
    "MULTI":      {"label": "Multi-material", "ric": "7 - OTHER", "plastic": True,  "ef_virgin": 3.40, "ef_recycled": 2.21, "cost_virgin": 2.50, "cost_recycled": 2.50},
}

# Backwards-compatible flat tables (still imported by other modules)
EMISSION_FACTORS = {
    "Virgin PET": 2.35, "rPET": 0.72, "Virgin HDPE": 2.10, "rHDPE": 0.85,
    "Virgin PP": 2.05, "rPP": 0.90, "Glass": 0.82, "Recycled Glass": 0.45,
    "Paperboard": 0.95, "Recycled Paperboard": 0.55, "Aluminum": 8.20,
    "Recycled Aluminum": 1.20, "Steel / Stainless": 2.80, "Multi-material / Other": 3.40,
}
MATERIAL_COSTS = {
    "Virgin PET": 1.45, "rPET": 1.75, "Virgin HDPE": 1.55, "rHDPE": 1.70,
    "Virgin PP": 1.50, "rPP": 1.65, "Glass": 0.45, "Paperboard": 1.10,
    "Aluminum": 3.80, "Steel / Stainless": 2.20, "Multi-material / Other": 2.50,
}

# Value of each recyclability designation (share of component mass recoverable in its stream)
DESIGNATION_VALUE = {"Compatible": 1.0, "Limited": 0.5, "Incompatible": 0.0, "Non-Recyclable": 0.0}

# PPWR Art. 6 recyclability performance grades (Regulation (EU) 2025/40, Annex II)
PPWR_GRADE_BANDS = [("A", 95.0), ("B", 80.0), ("C", 70.0)]


def classify_material(material_type: Optional[str], sub_material: Optional[str] = None) -> str:
    """
    Maps a free-text material description to a material family key.
    Uses whole-token matching so e.g. 'PRINTING' never matches 'TIN' and
    'PP + Metal Spring' resolves to PP (the spring mass is handled as a disruptor).
    """
    text = f"{material_type or ''} {sub_material or ''}".upper()
    tokens = set(re.findall(r"[A-Z]+", text))

    def has(*words: str) -> bool:
        return any(w in tokens for w in words)

    primary = (material_type or "").upper()
    ptokens = set(re.findall(r"[A-Z]+", primary))

    # Resolve on the primary material_type first, then fall back to sub_material text
    for toks, src in ((ptokens, primary), (tokens, text)):
        if not toks:
            continue
        if {"MULTI", "LAMINATE", "MIXED"} & toks or ("OTHER" in toks and len(toks) <= 3):
            return "MULTI"
        if {"PET", "RPET", "PETG", "TEREPHTHALATE"} & toks:
            return "PET"
        if {"HDPE", "RHDPE"} & toks:
            return "HDPE"
        if {"LDPE", "LLDPE", "RLDPE", "PE"} & toks:
            return "LDPE"
        if {"PP", "RPP", "POLYPROPYLENE"} & toks:
            return "PP"
        if {"PS", "POLYSTYRENE"} & toks:
            return "PS"
        if {"GLASS", "FLINT"} & toks:
            return "GLASS"
        if {"PAPER", "PAPERBOARD", "BOARD", "CARTON", "CARDBOARD", "KRAFT", "CORRUGATED", "FIBRE", "FIBER", "FSC"} & toks:
            return "PAPER"
        if {"ALUMINUM", "ALUMINIUM", "ALU"} & toks:
            return "ALUMINIUM"
        if {"STEEL", "STAINLESS", "TINPLATE"} & toks:
            return "STEEL"
        if "POLYETHYLENE" in toks:
            return "HDPE"
    return "MULTI"


def material_info(material_type: Optional[str], sub_material: Optional[str] = None) -> Dict[str, Any]:
    key = classify_material(material_type, sub_material)
    return {"family": key, **MATERIAL_FAMILIES[key]}


PLASTIC_TOKENS = {"PE", "PP", "PET", "HDPE", "LDPE", "LLDPE", "PS", "PVC", "EVOH", "ABS", "SAN", "PETG",
                  "RPET", "RPP", "RHDPE", "PLASTIC", "POLYMER", "POLYPROPYLENE", "POLYETHYLENE", "SURLYN", "ACRYLIC"}


def is_plastic(material_type: Optional[str], sub_material: Optional[str] = None) -> bool:
    """Multi-material parts only count as plastic when their specification names a polymer."""
    fam = classify_material(material_type, sub_material)
    if fam != "MULTI":
        return MATERIAL_FAMILIES[fam]["plastic"]
    tokens = set(re.findall(r"[A-Z]+", f"{material_type or ''} {sub_material or ''}".upper()))
    return bool(tokens & PLASTIC_TOKENS)


def _pcr_fraction(pct: Optional[float]) -> float:
    return min(max((pct or 0.0) / 100.0, 0.0), 1.0)


def calculate_component_carbon(weight_g: float, material_type: str, verified_pcr_pct: float,
                               sub_material: Optional[str] = None) -> float:
    """kg CO2e for one component: weight x (virgin/recycled blended emission factor)."""
    fam = MATERIAL_FAMILIES[classify_material(material_type, sub_material)]
    f = _pcr_fraction(verified_pcr_pct)
    blended = (1.0 - f) * fam["ef_virgin"] + f * fam["ef_recycled"]
    return max(weight_g or 0.0, 0.0) / 1000.0 * blended


def calculate_component_cost(weight_g: float, material_type: str, pcr_pct: float,
                             sub_material: Optional[str] = None) -> float:
    """Indicative material cost (EUR) for one component: weight x blended EUR/kg."""
    fam = MATERIAL_FAMILIES[classify_material(material_type, sub_material)]
    f = _pcr_fraction(pcr_pct)
    blended = (1.0 - f) * fam["cost_virgin"] + f * fam["cost_recycled"]
    return max(weight_g or 0.0, 0.0) / 1000.0 * blended


def calculate_empty_space_ratio(
    prod_l: float, prod_w: float, prod_h: float,
    pack_l: float, pack_w: float, pack_h: float
) -> Dict[str, Any]:
    """
    Empty Space Ratio = (Pack Volume - Product Volume) / Pack Volume * 100
    Returns data_missing=True instead of a misleading number when dimensions are absent.
    """
    dims = [prod_l, prod_w, prod_h, pack_l, pack_w, pack_h]
    if any(d is None or d <= 0 for d in dims):
        return {"empty_space_pct": 0.0, "product_vol_cm3": 0.0, "pack_vol_cm3": 0.0,
                "empty_vol_cm3": 0.0, "data_missing": True}

    prod_volume_cm3 = (prod_l * prod_w * prod_h) / 1000.0
    pack_volume_cm3 = (pack_l * pack_w * pack_h) / 1000.0
    empty_volume_cm3 = max(0.0, pack_volume_cm3 - prod_volume_cm3)
    return {
        "empty_space_pct": round(empty_volume_cm3 / pack_volume_cm3 * 100.0, 1),
        "product_vol_cm3": round(prod_volume_cm3, 1),
        "pack_vol_cm3": round(pack_volume_cm3, 1),
        "empty_vol_cm3": round(empty_volume_cm3, 1),
        "data_missing": False,
        # A product larger than its pack means the dimension data is inconsistent
        "dimension_conflict": prod_volume_cm3 > pack_volume_cm3 * 1.001,
    }


def calculate_recyclability_performance(components: List[Dict[str, Any]]) -> Dict[str, Any]:
    """
    Mass-weighted recyclability performance (% of packaging mass recoverable in its
    sorting stream) mapped to PPWR Art. 6 grade bands A (>=95%), B (>=80%), C (>=70%).
    A component carrying a sorting disruptor (e.g. metal spring) counts as 0% recoverable.
    """
    total = sum(max(c.get("weight_g", 0) or 0, 0) for c in components)
    if total <= 0:
        return {"performance_pct": 0.0, "ppwr_grade": "N/A", "recyclable_2030": False, "weakest_component": None}

    recovered = 0.0
    weakest, weakest_loss = None, -1.0
    for c in components:
        w = max(c.get("weight_g", 0) or 0, 0)
        value = 0.0 if c.get("contains_metal_or_disruptor") else DESIGNATION_VALUE.get(
            c.get("recyclability_designation") or "Compatible", 0.5)
        recovered += w * value
        loss = w * (1.0 - value)
        if loss > weakest_loss and loss > 0:
            weakest, weakest_loss = c.get("name") or c.get("component_name"), loss

    pct = round(recovered / total * 100.0, 1)
    grade = next((g for g, floor in PPWR_GRADE_BANDS if pct >= floor), "Below C")
    return {
        "performance_pct": pct,
        "ppwr_grade": grade,
        "recyclable_2030": grade in ("A", "B", "C"),
        "weakest_component": weakest,
    }


def calculate_circularity_score(
    components: List[Dict[str, Any]],
    empty_space_pct: float,
    is_refill: bool
) -> Dict[str, Any]:
    """
    Explainable MCI-inspired internal score (0-100). Not an Ellen MacArthur Foundation certification.
      - Verified recycled content (mass-weighted)          : up to 30 pts
      - Design for Recycling (mass-weighted recoverability) : up to 40 pts
      - Material efficiency (empty space)                   : up to 20 pts
      - Reuse / refill capability                           : up to 10 pts (2 pts single-use)
    """
    if not components:
        return {"circularity_score": 0.0, "indicative_grade": "F", "breakdown": {}}

    total_weight = sum(max(c.get("weight_g", 0) or 0, 0) for c in components)
    if total_weight <= 0:
        return {"circularity_score": 0.0, "indicative_grade": "F", "breakdown": {}}

    weighted_pcr = sum(max(c.get("weight_g", 0) or 0, 0) * _pcr_fraction(c.get("evidence_pcr_percent")) for c in components)
    pcr_score = weighted_pcr / total_weight * 30.0

    # Design for recycling: disruptor-carrying components keep a small residual (25%) for the
    # separable share of their mass; otherwise the designation value applies.
    recyclability_points = 0.0
    has_disruptor = False
    for c in components:
        frac = max(c.get("weight_g", 0) or 0, 0) / total_weight
        if c.get("contains_metal_or_disruptor"):
            has_disruptor = True
            value = 0.25
        else:
            desig = c.get("recyclability_designation") or "Compatible"
            value = {"Compatible": 1.0, "Limited": 0.625}.get(desig, 0.125)
        recyclability_points += frac * value * 40.0

    if empty_space_pct <= 20.0:
        efficiency_score = 20.0
    elif empty_space_pct <= 40.0:
        efficiency_score = 20.0 - ((empty_space_pct - 20.0) / 20.0) * 8.0
    else:
        efficiency_score = max(2.0, 12.0 - ((empty_space_pct - 40.0) / 60.0) * 10.0)

    refill_score = 10.0 if is_refill else 2.0

    final_score = min(100.0, max(0.0, round(pcr_score + recyclability_points + efficiency_score + refill_score, 1)))

    if final_score >= 88.0:
        grade = "A"
    elif final_score >= 75.0:
        grade = "B"
    elif final_score >= 60.0:
        grade = "C"
    elif final_score >= 45.0:
        grade = "D"
    elif final_score >= 30.0:
        grade = "E"
    else:
        grade = "F"
    # A sorting disruptor caps the indicative grade at D regardless of other merits
    if has_disruptor and grade in ("A", "B", "C"):
        grade = "D"

    recyc = calculate_recyclability_performance(components)
    return {
        "circularity_score": final_score,
        "indicative_grade": grade,
        "breakdown": {
            "pcr_contribution": round(pcr_score, 1),
            "recyclability_contribution": round(recyclability_points, 1),
            "efficiency_contribution": round(efficiency_score, 1),
            "reuse_contribution": round(refill_score, 1),
            "has_disruptor": has_disruptor,
            "recyclability_performance_pct": recyc["performance_pct"],
            "ppwr_recyclability_grade": recyc["ppwr_grade"],
        }
    }


def _normalize_overrides(raw: Any) -> Dict[str, Dict[str, Any]]:
    """JSON object keys are always strings; normalise so int and str ids both match."""
    if not isinstance(raw, dict):
        return {}
    return {str(k): (v or {}) for k, v in raw.items()}


def simulate_engineering_change(
    current_spec: Dict[str, Any],
    proposed_changes: Dict[str, Any]
) -> Dict[str, Any]:
    """What-if impact of material swaps, light-weighting, disruptor removal, PCR increase or resizing."""
    base_components = current_spec.get("components", [])
    overrides = _normalize_overrides(proposed_changes.get("component_overrides", {}))

    mod_components = []
    for c in base_components:
        comp_copy = dict(c)
        comp_copy.update(overrides.get(str(c.get("id")), {}))
        # Removing a disruptor without stating a designation implies the stream becomes compatible
        ov = overrides.get(str(c.get("id")), {})
        if c.get("contains_metal_or_disruptor") and ov.get("contains_metal_or_disruptor") is False \
                and "recyclability_designation" not in ov:
            comp_copy["recyclability_designation"] = "Compatible"
        mod_components.append(comp_copy)

    base_empty = current_spec.get("empty_space_pct", 30.0)
    mod_empty = proposed_changes.get("empty_space_pct", base_empty)
    base_refill = current_spec.get("is_refill", False)
    mod_refill = proposed_changes.get("is_refill", base_refill)

    def totals(comps, empty, refill):
        weight = sum(c.get("weight_g", 0) or 0 for c in comps)
        carbon = sum(calculate_component_carbon(c.get("weight_g", 0), c.get("material_type", ""),
                                                c.get("evidence_pcr_percent", 0), c.get("sub_material")) for c in comps)
        cost = sum(calculate_component_cost(c.get("weight_g", 0), c.get("material_type", ""),
                                            c.get("evidence_pcr_percent", 0), c.get("sub_material")) for c in comps)
        circ = calculate_circularity_score(comps, empty, refill)
        recyc = calculate_recyclability_performance(comps)
        return weight, carbon, cost, circ, recyc

    bw, bc, bcost, bcirc, brec = totals(base_components, base_empty, base_refill)
    mw, mc, mcost, mcirc, mrec = totals(mod_components, mod_empty, mod_refill)

    def pct(new, old):
        return round((new - old) / old * 100.0, 1) if old else 0.0

    def block(w, c, cost, circ, rec, empty):
        return {
            "total_weight_g": round(w, 1),
            "carbon_kgco2": round(c, 4),
            "material_cost_eur": round(cost, 4),
            "circularity_score": circ["circularity_score"],
            "indicative_grade": circ["indicative_grade"],
            "recyclability_performance_pct": rec["performance_pct"],
            "ppwr_recyclability_grade": rec["ppwr_grade"],
            "empty_space_pct": round(empty, 1),
        }

    return {
        "baseline": block(bw, bc, bcost, bcirc, brec, base_empty),
        "modified": block(mw, mc, mcost, mcirc, mrec, mod_empty),
        "deltas": {
            "delta_weight_g": round(mw - bw, 2),
            "delta_weight_pct": pct(mw, bw),
            "delta_carbon_kg": round(mc - bc, 4),
            "delta_carbon_pct": pct(mc, bc),
            "delta_circularity": round(mcirc["circularity_score"] - bcirc["circularity_score"], 1),
            "delta_cost_pct": pct(mcost, bcost),
            "delta_cost_eur": round(mcost - bcost, 4),
        },
        "method": "Carbon = Σ weight × blended(virgin, recycled) factor; cost = Σ weight × blended €/kg; "
                  "recyclability = mass share recoverable in stream (disruptor components count as 0%).",
    }
