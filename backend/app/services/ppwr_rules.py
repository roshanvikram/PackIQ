"""
PACKIQ AI - PPWR Gap Assessment Module
Evaluates packaging readiness against Regulation (EU) 2025/40 on packaging and packaging waste (PPWR),
published in the Official Journal on 22 January 2025, generally applicable from 12 August 2026.

Every rule returns: status, risk, the measured value, the threshold applied, the calculation used,
and the evidence still missing. Thresholds live in RULE_CONFIG so they can be reviewed and versioned.
Internal engineering model — not legal advice or accredited certification.
"""
from typing import List, Dict, Any, Optional
from .calculator import (
    classify_material, is_plastic, calculate_recyclability_performance, MATERIAL_FAMILIES
)
from .evidence import supplier_cert_summary

RULESET_VERSION = "PPWR (EU) 2025/40 — PACKIQ ruleset v2.0"

RULE_CONFIG = {
    # Art. 7(1): minimum recycled content in the plastic part of packaging, from 1 Jan 2030 (2040 in brackets)
    "pcr_contact_sensitive_pet": (30.0, 50.0),
    "pcr_contact_sensitive_other": (10.0, 25.0),
    "pcr_single_use_beverage_bottle": (30.0, 65.0),
    "pcr_other_plastic": (35.0, 65.0),
    # Art. 24: max empty space ratio for grouped, transport and e-commerce packaging (from 2030)
    "empty_space_legal_max_pct": 50.0,
    # PACKIQ internal design target for sales packaging under the Art. 10 minimisation duty
    "empty_space_internal_target_pct": 40.0,
    # Art. 7 exemption: plastic part below 5% of the total packaging unit weight
    "plastic_minor_share_exemption_pct": 5.0,
}

# Product categories treated as contact-sensitive under Art. 3 definitions (food, feed, medicinal, medical devices…).
# Cosmetics / personal care are NOT in that definition, so they fall under the general 35% plastic target.
CONTACT_SENSITIVE_CATEGORIES = {"food", "beverage", "pharma", "pharmaceutical", "medical", "infant", "feed", "supplement"}

PPWR_REQUIREMENTS = [
    {
        "id": "PPWR-ART-05-SUB", "category": "Restricted Substances",
        "article": "Article 5 — Requirements for substances in packaging",
        "title": "Heavy metals & substances of concern",
        "legal_reference": "Regulation (EU) 2025/40, Art. 5", "effective_year": 2026,
        "description": "Sum of lead, cadmium, mercury and hexavalent chromium must not exceed 100 mg/kg. PFAS limits apply to food-contact packaging.",
        "threshold": "Pb+Cd+Hg+Cr(VI) ≤ 100 mg/kg",
        "evidence_required": "Supplier declaration of conformity / chemical test report per component.",
    },
    {
        "id": "PPWR-ART-06", "category": "Design for Recycling",
        "article": "Article 6 — Recyclable packaging",
        "title": "Recyclability performance grade",
        "legal_reference": "Regulation (EU) 2025/40, Art. 6 & Annex II", "effective_year": 2030,
        "description": "From 2030 packaging must reach recyclability performance grade A (≥95%), B (≥80%) or C (≥70%). Grade C is phased out in 2038.",
        "threshold": "Grade A/B/C (≥ 70% by mass) from 2030; A/B from 2038",
        "evidence_required": "Design-for-recycling assessment (e.g. RecyClass) per packaging unit.",
    },
    {
        "id": "PPWR-ART-07-PLASTIC", "category": "Recycled Plastic Content",
        "article": "Article 7 — Minimum recycled content in plastic packaging",
        "title": "Minimum post-consumer recycled content",
        "legal_reference": "Regulation (EU) 2025/40, Art. 7(1)", "effective_year": 2030,
        "description": "Plastic part of packaging: 30% for contact-sensitive PET, 10% for other contact-sensitive plastics, 30% for single-use beverage bottles, 35% for all other plastic packaging (2030).",
        "threshold": "30 / 10 / 30 / 35 % by 2030 depending on category",
        "evidence_required": "Third-party chain of custody (ISCC PLUS, EuCertPlast, RecyClass Recycled Content).",
    },
    {
        "id": "PPWR-ART-10-MIN", "category": "Packaging Minimisation",
        "article": "Articles 10 & 24 — Minimisation and empty space ratio",
        "title": "Packaging minimisation & empty space",
        "legal_reference": "Regulation (EU) 2025/40, Art. 10 and Art. 24", "effective_year": 2030,
        "description": "Packaging weight and volume must be minimised (Art. 10). Grouped, transport and e-commerce packaging may not exceed a 50% empty space ratio (Art. 24). PACKIQ applies a stricter 40% internal design target to sales packaging.",
        "threshold": "≤ 50% legal (Art. 24) · ≤ 40% PACKIQ target",
        "evidence_required": "Dimension drawings and minimisation justification in technical documentation.",
    },
    {
        "id": "PPWR-ART-12-LBL", "category": "Labelling",
        "article": "Article 12 — Labelling of packaging",
        "title": "Harmonised material composition label",
        "legal_reference": "Regulation (EU) 2025/40, Art. 12", "effective_year": 2028,
        "description": "Packaging must carry a harmonised label on material composition to support consumer sorting (applies once implementing acts take effect).",
        "threshold": "Harmonised pictogram on packaging artwork",
        "evidence_required": "Approved artwork showing the harmonised label.",
    },
    {
        "id": "PPWR-ART-38-DOC", "category": "Technical Documentation",
        "article": "Conformity assessment & technical documentation",
        "title": "Technical documentation & supplier evidence",
        "legal_reference": "Regulation (EU) 2025/40, Art. 38–39 & Annex VII", "effective_year": 2026,
        "description": "Manufacturers must draw up technical documentation and an EU declaration of conformity and keep it for 10 years.",
        "threshold": "Complete BOM + valid supplier certificates for every sourced component",
        "evidence_required": "PACKIQ technical dossier export plus supplier certificates.",
    },
]


def _is_contact_sensitive(product) -> bool:
    cat = (getattr(product, "category", "") or "").lower()
    return any(k in cat for k in CONTACT_SENSITIVE_CATEGORIES)


def pcr_target_for(product, components) -> Dict[str, Any]:
    """Selects the applicable Art. 7 target based on the dominant plastic and contact sensitivity."""
    plastic = [c for c in components if is_plastic(c.material_type, c.sub_material)]
    if not plastic:
        return {"applies": False, "reason": "No plastic components"}
    total = sum(c.weight_g or 0 for c in components)
    plastic_share = sum(c.weight_g or 0 for c in plastic) / total * 100 if total else 0
    if plastic_share < RULE_CONFIG["plastic_minor_share_exemption_pct"]:
        return {"applies": False, "plastic_share_pct": round(plastic_share, 1),
                "reason": f"Plastic is {plastic_share:.1f}% of the packaging unit (< 5% exemption)"}
    by_family: Dict[str, float] = {}
    for c in plastic:
        fam = classify_material(c.material_type, c.sub_material)
        by_family[fam] = by_family.get(fam, 0.0) + (c.weight_g or 0.0)
    dominant = max(by_family.items(), key=lambda kv: kv[1])[0]
    contact = _is_contact_sensitive(product)
    if contact and dominant == "PET":
        key, label = "pcr_contact_sensitive_pet", "contact-sensitive, PET major component"
    elif contact:
        key, label = "pcr_contact_sensitive_other", "contact-sensitive, non-PET"
    else:
        key, label = "pcr_other_plastic", "non-contact-sensitive plastic packaging (cosmetics & personal care)"
    t2030, t2040 = RULE_CONFIG[key]
    return {"applies": True, "target_2030": t2030, "target_2040": t2040, "basis": label,
            "dominant_plastic": MATERIAL_FAMILIES[dominant]["label"]}


def _card(rule_id, title, category, status, risk, required, available, missing, action, year, calc, ref):
    return {
        "rule_id": rule_id, "title": title, "category": category, "status": status,
        "risk_severity": risk, "required_info": required, "available_info": available,
        "missing_evidence": missing, "recommended_action": action, "effective_year": year,
        "calculation": calc, "legal_reference": ref,
    }


def assess_product_ppwr(product, components, empty_space_pct: float,
                        empty_space_data_missing: bool = False) -> List[Dict[str, Any]]:
    """Evaluates one product against each PPWR requirement and returns explainable cards."""
    results = []
    comp_dicts = [{
        "name": c.component_name, "weight_g": c.weight_g,
        "recyclability_designation": c.recyclability_designation,
        "contains_metal_or_disruptor": c.contains_metal_or_disruptor or
        bool(c.pump_type and "metal" in c.pump_type.lower()),
    } for c in components]

    # --- Art. 5 substances: no lab data is modelled, so report evidence status honestly
    results.append(_card(
        "PPWR-ART-05-SUB", "Restricted substances (Art. 5)", "Restricted Substances",
        "Evidence Required", "Medium",
        "Pb + Cd + Hg + Cr(VI) ≤ 100 mg/kg per packaging component",
        "No substance test data recorded in the digital twin",
        "Supplier declaration of conformity or test report for each component.",
        "Request heavy-metal declarations from every supplier and attach them to the component records.",
        2026, "Not calculable — requires laboratory or supplier evidence.", "Art. 5"))

    # --- Art. 6 recyclability performance grade
    rec = calculate_recyclability_performance(comp_dicts)
    disruptors = [c["name"] for c in comp_dicts if c["contains_metal_or_disruptor"]]
    if rec["ppwr_grade"] in ("A", "B"):
        status, risk = "Compliant", "Low"
        missing = "None for 2030. Retain design-for-recycling assessment."
        action = "Keep the current mono-material design and document it."
    elif rec["ppwr_grade"] == "C":
        status, risk = "At Risk", "Medium"
        missing = "Meets 2030 minimum (Grade C) but Grade C is no longer allowed from 2038."
        action = f"Improve the weakest component ({rec['weakest_component']}) to reach Grade B (≥80%)."
    else:
        status, risk = "Non-Compliant", "Critical"
        missing = f"Recyclability {rec['performance_pct']}% is below the 70% Grade C floor required from 2030."
        action = (f"Replace {', '.join(disruptors)} with a metal-free mono-material alternative."
                  if disruptors else f"Redesign {rec['weakest_component']} for stream compatibility.")
    results.append(_card(
        "PPWR-ART-06", "Design for recycling (Art. 6)", "Design for Recycling", status, risk,
        "Recyclability performance grade A/B/C (≥ 70% of packaging mass recyclable at scale)",
        f"{rec['performance_pct']}% recyclable by mass → Grade {rec['ppwr_grade']}"
        + (f" · disruptor in {', '.join(disruptors)}" if disruptors else ""),
        missing, action, 2030,
        "Σ(component weight × stream value) / total weight; disruptor components count as 0%.",
        "Art. 6 & Annex II"))

    # --- Art. 7 recycled content
    target = pcr_target_for(product, components)
    if not target["applies"] and target.get("plastic_share_pct") is not None:
        results.append(_card(
            "PPWR-ART-07-PLASTIC", "Minimum recycled content (exempt)", "Recycled Plastic Content", "Compliant", "Low",
            "Plastic part < 5% of packaging unit weight is exempt", target["reason"], "None.",
            "Re-check if the plastic share increases.", 2030, "Σ plastic weight / Σ packaging weight", "Art. 7"))
    if target["applies"]:
        plastic = [c for c in components if is_plastic(c.material_type, c.sub_material)]
        total = sum(c.weight_g for c in plastic)
        verified = sum(c.weight_g * (c.evidence_pcr_percent or 0) / 100.0 for c in plastic)
        declared = sum(c.weight_g * (c.declared_pcr_percent or 0) / 100.0 for c in plastic)
        pct = verified / total * 100.0 if total else 0.0
        decl_pct = declared / total * 100.0 if total else 0.0
        t = target["target_2030"]
        if pct >= t:
            st, rk = "Compliant", "Low"
            miss = "None. Verified recycled content meets the 2030 target."
            act = f"Plan for the 2040 target of {target['target_2040']:.0f}%."
        elif pct > 0:
            st, rk = "At Risk", "High"
            miss = f"Gap of {t - pct:.1f} percentage points to the {t:.0f}% target."
            act = "Raise certified PCR share with the resin supplier and secure chain-of-custody certificates."
        else:
            st, rk = "Non-Compliant", "Critical"
            miss = ("Declared PCR has no verified chain of custody." if decl_pct > 0
                    else "No verified recycled content in the plastic part.")
            act = "Specify certified PCR resin in purchase orders and obtain ISCC PLUS / EuCertPlast evidence."
        results.append(_card(
            "PPWR-ART-07-PLASTIC", f"Minimum recycled content (target {t:.0f}%)", "Recycled Plastic Content",
            st, rk, f"≥ {t:.0f}% verified PCR by 2030 ({target['basis']})",
            f"{pct:.1f}% verified PCR ({decl_pct:.1f}% declared) across {total:.1f} g plastic",
            miss, act, 2030,
            "Σ(plastic weight × verified PCR%) / Σ plastic weight. Only certified (evidence) PCR counts.",
            "Art. 7(1)"))

    # --- Art. 10 / 24 minimisation & empty space
    legal = RULE_CONFIG["empty_space_legal_max_pct"]
    internal = RULE_CONFIG["empty_space_internal_target_pct"]
    if empty_space_data_missing:
        st, rk, miss = "Evidence Required", "Medium", "Product or pack dimensions are missing."
        act = "Record product and outer pack dimensions (L×W×H, mm)."
    elif empty_space_pct > legal:
        st, rk = "Non-Compliant", "High"
        miss = f"Empty space {empty_space_pct:.1f}% exceeds the 50% Art. 24 maximum."
        act = "Right-size the outer pack and remove voids, inserts or false bottoms."
    elif empty_space_pct > internal:
        st, rk = "At Risk", "Medium"
        miss = f"Empty space {empty_space_pct:.1f}% is within the legal 50% limit but above the 40% PACKIQ target."
        act = "Reduce pack dimensions to reach ≤ 40% empty space."
    else:
        st, rk, miss = "Compliant", "Low", "None. Empty space is within the 40% target."
        act = "Keep dimension drawings and minimisation rationale in the technical file."
    results.append(_card(
        "PPWR-ART-10-MIN", "Minimisation & empty space (Art. 10 / 24)", "Packaging Minimisation", st, rk,
        "≤ 50% empty space (Art. 24) · PACKIQ target ≤ 40%",
        "Dimensions missing" if empty_space_data_missing else f"{empty_space_pct:.1f}% empty space measured",
        miss, act, 2030, "(pack volume − product volume) / pack volume × 100", "Art. 10 & Art. 24"))

    # --- Art. 12 labelling: artwork evidence not modelled
    results.append(_card(
        "PPWR-ART-12-LBL", "Harmonised labelling (Art. 12)", "Labelling", "Evidence Required", "Low",
        "Harmonised material-composition label on the packaging",
        "No artwork evidence recorded", "Approved artwork with the harmonised label.",
        "Add the harmonised label to the next artwork revision once the implementing act is published.",
        2028, "Not calculable — requires artwork evidence.", "Art. 12"))

    # --- Technical documentation: every sourced component needs a supplier with a valid certificate
    sourced = [c for c in components if c.supplier]
    unsourced = [c.component_name for c in components if not c.supplier]
    weak = []
    for c in sourced:
        s = supplier_cert_summary(c.supplier)
        if not s["valid"]:
            weak.append(f"{c.component_name} ({c.supplier.name})")
    if not components:
        st, rk, avail = "Non-Compliant", "High", "No BOM components recorded"
    elif not unsourced and not weak:
        st, rk, avail = "Compliant", "Low", f"All {len(components)} components linked to suppliers with valid certificates"
    else:
        st, rk = "At Risk", "Medium"
        parts = []
        if unsourced:
            parts.append(f"no supplier: {', '.join(unsourced)}")
        if weak:
            parts.append(f"no valid certificate: {', '.join(weak)}")
        avail = "; ".join(parts)
    results.append(_card(
        "PPWR-ART-38-DOC", "Technical documentation (Art. 38–39)", "Technical Documentation", st, rk,
        "Complete BOM with traceable supplier and valid certificates", avail,
        "None." if st == "Compliant" else "Supplier link and/or valid certificate for the listed components.",
        "Keep documentation for 10 years." if st == "Compliant" else "Request current certificates and link suppliers to every component.",
        2026, "Certificates judged by expiry date against today.", "Art. 38–39"))

    return results


def overall_status(cards: List[Dict[str, Any]]) -> str:
    """Worst determinable status. 'Evidence Required' items do not decide the outcome on their own."""
    statuses = [c["status"] for c in cards]
    if "Non-Compliant" in statuses:
        return "Non-Compliant"
    if "At Risk" in statuses:
        return "At Risk"
    return "Compliant"


# ---------------- Editable ruleset (persisted next to the database) ----------------
import json as _json
import os as _os

_CONFIG_PATH = _os.getenv("PACKIQ_RULESET_PATH") or _os.path.join(_os.path.dirname(_os.path.dirname(_os.path.dirname(__file__))), "ruleset_config.json")
_DEFAULTS = {k: (list(v) if isinstance(v, tuple) else v) for k, v in RULE_CONFIG.items()}
EDITABLE_RULES = {
    "empty_space_internal_target_pct": ("PACKIQ empty-space target for sales packaging (%)", 10, 60),
    "empty_space_legal_max_pct": ("Art. 24 empty-space maximum (%)", 20, 80),
    "pcr_contact_sensitive_pet": ("Art. 7 contact-sensitive PET — 2030 / 2040 (%)", 0, 100),
    "pcr_contact_sensitive_other": ("Art. 7 contact-sensitive non-PET — 2030 / 2040 (%)", 0, 100),
    "pcr_other_plastic": ("Art. 7 other plastic packaging — 2030 / 2040 (%)", 0, 100),
    "plastic_minor_share_exemption_pct": ("Art. 7 exemption when plastic is below this share of the unit (%)", 0, 20),
}


def get_rule_settings() -> dict:
    return {"values": {k: (list(v) if isinstance(v, tuple) else v) for k, v in RULE_CONFIG.items()},
            "defaults": _DEFAULTS,
            "fields": {k: {"label": l, "min": lo, "max": hi} for k, (l, lo, hi) in EDITABLE_RULES.items()},
            "ruleset": RULESET_VERSION}


def update_rule_settings(values: dict) -> dict:
    """Validates and applies new thresholds in place (all modules read the same dict) and persists them."""
    clean = {}
    for k, v in (values or {}).items():
        if k not in EDITABLE_RULES:
            raise ValueError(f"Unknown setting '{k}'")
        _, lo, hi = EDITABLE_RULES[k]
        if isinstance(RULE_CONFIG[k], tuple):
            if not isinstance(v, (list, tuple)) or len(v) != 2:
                raise ValueError(f"{k} needs [2030, 2040] values")
            a, b = float(v[0]), float(v[1])
            if not (lo <= a <= hi and lo <= b <= hi):
                raise ValueError(f"{k} must be between {lo} and {hi}")
            if b < a:
                raise ValueError(f"{k}: the 2040 target cannot be lower than the 2030 target")
            clean[k] = (a, b)
        else:
            f = float(v)
            if not lo <= f <= hi:
                raise ValueError(f"{k} must be between {lo} and {hi}")
            clean[k] = f
    merged = {**RULE_CONFIG, **clean}
    if merged["empty_space_internal_target_pct"] > merged["empty_space_legal_max_pct"]:
        raise ValueError("The internal empty-space target cannot be above the legal maximum")
    RULE_CONFIG.update(clean)
    with open(_CONFIG_PATH, "w", encoding="utf-8") as fh:
        _json.dump({k: (list(v) if isinstance(v, tuple) else v) for k, v in RULE_CONFIG.items()}, fh, indent=2)
    return get_rule_settings()


def reset_rule_settings() -> dict:
    RULE_CONFIG.update({k: (tuple(v) if isinstance(v, list) else v) for k, v in _DEFAULTS.items()})
    if _os.path.exists(_CONFIG_PATH):
        _os.remove(_CONFIG_PATH)
    return get_rule_settings()


def _load_persisted():
    if _os.path.exists(_CONFIG_PATH):
        try:
            with open(_CONFIG_PATH, encoding="utf-8") as fh:
                data = _json.load(fh)
            for k, v in data.items():
                if k in RULE_CONFIG:
                    RULE_CONFIG[k] = tuple(v) if isinstance(RULE_CONFIG[k], tuple) else float(v)
        except (OSError, ValueError):
            pass


_load_persisted()
