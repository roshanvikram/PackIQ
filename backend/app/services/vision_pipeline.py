"""
PACKIQ Vision AI — analysis pipeline.
Measures uploaded photos with Pillow, identifies the product (database → benchmark → category),
and computes every metric, diagnostic and alternative from the resulting component BOM.
"""
import io
import re
import hashlib
from datetime import datetime
from typing import Dict, Any, List, Optional
from sqlalchemy.orm import Session

from ..models import Product, AuditLog
from .calculator import (
    calculate_component_carbon, calculate_component_cost, calculate_empty_space_ratio,
    calculate_circularity_score, calculate_recyclability_performance, classify_material, is_plastic,
    simulate_engineering_change, MATERIAL_FAMILIES,
)

STREAM_FAMILIES = {"PET", "HDPE", "PP", "GLASS", "PAPER", "ALUMINIUM", "STEEL"}


# ----------------- REAL IMAGE ANALYSIS -----------------
def analyze_image_pixels(data: bytes) -> Dict[str, Any]:
    """
    Measures what is actually in the photo: object bounding box (vs. corner background), aspect ratio,
    dominant colours, near-black pixel share (possible carbon-black colourant) and brightness.
    Returns {} if the bytes are not a readable image.
    """
    try:
        from PIL import Image, ImageStat
    except ImportError:
        return {}
    try:
        img = Image.open(io.BytesIO(data))
        fmt = img.format or "UNKNOWN"
        w0, h0 = img.size
        has_alpha = img.mode in ("RGBA", "LA") or "transparency" in img.info
        rgb = img.convert("RGB")
        rgb.thumbnail((256, 256))
        w, h = rgb.size
        px = list(rgb.getdata())

        def patch(x0, y0):
            return [rgb.getpixel((min(x, w - 1), min(y, h - 1))) for x in range(x0, x0 + 6) for y in range(y0, y0 + 6)]
        corners = patch(0, 0) + patch(max(w - 6, 0), 0) + patch(0, max(h - 6, 0)) + patch(max(w - 6, 0), max(h - 6, 0))
        bg = tuple(sorted(c[i] for c in corners)[len(corners) // 2] for i in range(3))

        def dist(a, b):
            return abs(a[0] - b[0]) + abs(a[1] - b[1]) + abs(a[2] - b[2])

        mask = [dist(p, bg) > 60 for p in px]
        fg = [p for p, m in zip(px, mask) if m]
        fg_share = len(fg) / max(len(px), 1)
        if fg and fg_share > 0.02:
            xs = [i % w for i, m in enumerate(mask) if m]
            ys = [i // w for i, m in enumerate(mask) if m]
            bw, bh = max(xs) - min(xs) + 1, max(ys) - min(ys) + 1
        else:
            bw, bh, fg = w, h, px
        aspect = round(bh / max(bw, 1), 2)

        def lum(p):
            return 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]

        def sat(p):
            return (max(p) - min(p)) / max(max(p), 1)

        dark = sum(1 for p in fg if lum(p) < 45) / max(len(fg), 1)
        clear = sum(1 for p in fg if sat(p) < 0.12 and lum(p) > 170) / max(len(fg), 1)

        strip = Image.new("RGB", (min(len(fg), 65536), 1))
        strip.putdata(fg[:65536])
        pal = strip.quantize(colors=5, method=Image.Quantize.MEDIANCUT)
        palette = pal.getpalette() or []
        dominant = []
        for cnt, idx in sorted(pal.getcolors() or [], reverse=True)[:4]:
            r, g, b = palette[idx * 3: idx * 3 + 3]
            dominant.append({"hex": f"#{r:02x}{g:02x}{b:02x}", "share_pct": round(cnt / max(strip.width, 1) * 100, 1)})

        if aspect >= 2.2:
            shape = "tall & slim (bottle / tube / stick)"
        elif aspect >= 1.3:
            shape = "upright (bottle / flacon)"
        elif aspect >= 0.75:
            shape = "squat (jar / pot / tin)"
        else:
            shape = "wide (carton / compact)"

        return {
            "format": fmt, "width": w0, "height": h0, "sha256_12": hashlib.sha256(data).hexdigest()[:12],
            "foreground_share_pct": round(fg_share * 100, 1), "object_aspect_h_w": aspect, "shape_hint": shape,
            "dominant_colors": dominant, "dark_pixel_share_pct": round(dark * 100, 1),
            "clear_or_white_share_pct": round(clear * 100, 1),
            "mean_brightness": round(ImageStat.Stat(rgb.convert("L")).mean[0], 1), "has_alpha_channel": has_alpha,
        }
    except Exception:
        return {}


def _role_for(name: str) -> str:
    n = name.lower()
    if any(k in n for k in ("pump", "dropper", "atomizer", "actuator", "spray", "trigger")):
        return "Dispenser"
    if any(k in n for k in ("cap", "lid", "closure", "overcap")):
        return "Closure"
    if "label" in n or "sleeve" in n:
        return "Label"
    if any(k in n for k in ("carton", "box", "outer")):
        return "Secondary Pack"
    return "Primary Container"


def _vcomps(components_out: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    out = []
    for i, c in enumerate(components_out):
        desig = c.get("recyclability_designation") or "Compatible"
        out.append({
            "id": i, "name": c["name"], "weight_g": max(float(c.get("estimated_weight_g") or 0), 0.0),
            "material_type": c.get("_material_type") or c.get("predicted_material") or "",
            "sub_material": c.get("predicted_material") if c.get("_material_type") else None,
            "evidence_pcr_percent": min(max(float(c.get("verified_pcr_pct") or 0), 0), 100),
            "declared_pcr_percent": min(max(float(c.get("declared_pcr_pct") or 0), 0), 100),
            "recyclability_designation": "Incompatible" if desig in ("Non-Recyclable", "Incompatible") else desig,
            "contains_metal_or_disruptor": bool(c.get("contains_disruptor")),
        })
    return out


def _find_product(db: Session, search: str, brand: str, barcode: str):
    if barcode:
        p = db.query(Product).filter(Product.sku.ilike(f"%{barcode}%")).first()
        if p:
            return p, "SKU / barcode match"
    if search:
        p = db.query(Product).filter(Product.name.ilike(f"%{search}%")).first()
        if p:
            return p, "Product name match"
        words = [w for w in re.findall(r"[a-z0-9]+", search.lower()) if len(w) > 2]
        if words:
            for p in db.query(Product).all():
                if all(w in p.name.lower() for w in words):
                    return p, "Product name keyword match"
    if brand and not search:
        p = db.query(Product).filter(Product.brand.ilike(f"%{brand}%")).first()
        if p:
            return p, "Brand match"
    return None, None


def run_vision_pipeline(db: Session, images, product_name, brand, variant, barcode, fill_volume_ml, category,
                        manual_specs, actor_name, presets, benchmarks, header_parser) -> Dict[str, Any]:
    from .assessment_engine import component_dict
    from .data_quality import describe_disruptor
    images = images or []
    stamp = datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S UTC")

    # 1. Image measurement
    processed, clues, reports = [], [], []
    for img in images:
        raw = img.get("bytes", b"") or b""
        view = img.get("view_type", "front")
        px = analyze_image_pixels(raw) if raw else {}
        head = header_parser(raw) if raw else {"width": 0, "height": 0, "format": "NONE"}
        if px:
            reports.append({"view": view, **px})
            cols = ", ".join(f"{d['hex']} {d['share_pct']:.0f}%" for d in px["dominant_colors"][:3])
            clue = (f"{view.title()} · {px['width']}×{px['height']} {px['format']} · object {px['shape_hint']} "
                    f"(h/w {px['object_aspect_h_w']}) · colours {cols} · near-black pixels {px['dark_pixel_share_pct']}%")
        else:
            clue = f"{view.title()} · could not be decoded as an image — not analysed"
        clues.append(clue)
        processed.append({"filename": img.get("filename", "upload"), "view_type": view,
                          "format": px.get("format", head.get("format")), "width": px.get("width", head.get("width")),
                          "height": px.get("height", head.get("height")), "size_kb": round(len(raw) / 1024, 1),
                          "visual_clue": clue, "pixel_analysis": px or None})

    # 2. Identification
    search, brand_t, code = (product_name or "").strip(), (brand or "").strip(), (barcode or "").strip()
    matched, reason = _find_product(db, search, brand_t, code)
    preset = None
    if not matched:
        for p in presets:
            if code and code == p.get("barcode"):
                preset, reason = p, "Benchmark barcode match"
                break
            if search and (search.lower() in p["name"].lower() or p["name"].lower() in search.lower()):
                preset, reason = p, "Benchmark name match"
                break
    pre = preset or {}
    name = (matched.name if matched else None) or search or pre.get("name") or "Unidentified product"
    brand_r = brand_t or (matched.brand if matched else pre.get("brand", "Unknown brand"))
    cat = category or (matched.category if matched else pre.get("category", "Default"))
    vol = fill_volume_ml or (matched.fill_volume_ml if matched else pre.get("fill_volume_ml", 250.0))
    code_r = code or (matched.sku if matched else pre.get("barcode"))

    # 3. BOM
    comps: List[Dict[str, Any]] = []
    if matched and matched.components:
        for comp in matched.components:
            cd = component_dict(comp)
            fam = classify_material(comp.material_type, comp.sub_material)
            dis = cd["contains_metal_or_disruptor"]
            desig = comp.recyclability_designation or "Compatible"
            comps.append({
                "id": comp.id, "name": comp.component_name, "role": _role_for(comp.component_name),
                "predicted_material": comp.sub_material or comp.material_type, "_material_type": comp.material_type,
                "resin_code": MATERIAL_FAMILIES[fam]["ric"], "alternative_materials": [],
                "estimated_weight_g": float(comp.weight_g or 0), "declared_pcr_pct": float(comp.declared_pcr_percent or 0),
                "verified_pcr_pct": float(comp.evidence_pcr_percent or 0), "confidence": 0.99,
                "visual_evidence": f"From enterprise digital twin {matched.sku} ({comp.source_reference}).",
                "verification_needed": "Confirm redesign option with supplier." if dis else "None beyond normal batch checks.",
                "recyclability_designation": "Non-Recyclable" if desig == "Incompatible" else desig,
                "theoretically_recyclable": desig != "Incompatible", "design_compatible": desig == "Compatible" and not dis,
                "accepted_in_collection": True,
                "actually_recycled": desig == "Compatible" and not dis and fam in STREAM_FAMILIES,
                "contains_disruptor": dis, "disruptor_reason": describe_disruptor(comp)["root"] if dis else None,
                "provenance": "Document verified", "supplier_name": comp.supplier.name if comp.supplier else None,
            })
    elif preset:
        comps = [dict(c) for c in preset["components"]]
    else:
        b = benchmarks.get(cat, benchmarks["Default"])
        v = float(vol or 250.0)

        def bench(nm, role, mat, wt, conf, evid, ver):
            return {"name": nm, "role": role, "predicted_material": mat,
                    "resin_code": MATERIAL_FAMILIES[classify_material(mat)]["ric"], "alternative_materials": [],
                    "estimated_weight_g": wt, "declared_pcr_pct": 0.0, "verified_pcr_pct": 0.0, "confidence": conf,
                    "visual_evidence": evid, "verification_needed": ver, "recyclability_designation": "Compatible",
                    "theoretically_recyclable": True, "design_compatible": True, "accepted_in_collection": True,
                    "actually_recycled": True, "contains_disruptor": False, "disruptor_reason": None,
                    "provenance": "AI inferred"}
        comps = [
            bench(f"{cat} primary container", "Primary Container", b["container_material"],
                  round(v * b["container_weight_ratio"], 1), 0.6,
                  f"Category benchmark for {cat} at {v:g} ml (no database match).",
                  "Weigh the container and confirm the resin code on the base."),
            bench("Closure / dispenser", "Closure", b["closure_material"], b["closure_weight"], 0.55,
                  "Category benchmark closure (type not confirmed).",
                  "Check whether the closure is a pump with a metal spring."),
        ]

    # Measured image evidence can flag a dark (possibly carbon-black) plastic container
    flags = [r for r in reports if r["view"] in ("front", "back", "bottom")
             and r["dark_pixel_share_pct"] >= 45 and r["foreground_share_pct"] > 5]
    if flags and comps:
        cont = next((c for c in comps if c.get("role") == "Primary Container"), comps[0])
        fam = classify_material(cont.get("_material_type") or cont["predicted_material"])
        if MATERIAL_FAMILIES[fam]["plastic"] and not cont.get("contains_disruptor"):
            share = max(r["dark_pixel_share_pct"] for r in flags)
            cont["verification_needed"] = (f"Photo shows {share:.0f}% near-black pixels — confirm the pigment is "
                                           "NIR-detectable (carbon black blocks NIR sorting).")
            cont["image_flag"] = "possible_carbon_black"
        else:
            flags = []

    if manual_specs and "components" in manual_specs:
        for i, uc in enumerate(manual_specs["components"]):
            if i < len(comps):
                comps[i].update(uc)
                comps[i]["provenance"] = "Human approved"

    vc = _vcomps(comps)
    total = sum(c["weight_g"] for c in vc)
    decl = round(sum(c["weight_g"] * c["declared_pcr_percent"] / 100 for c in vc) / total * 100, 1) if total else 0.0
    verf = round(sum(c["weight_g"] * c["evidence_pcr_percent"] / 100 for c in vc) / total * 100, 1) if total else 0.0

    if matched:
        dims = [matched.product_length_mm, matched.product_width_mm, matched.product_height_mm,
                matched.pack_length_mm, matched.pack_width_mm, matched.pack_height_mm]
    elif preset and preset.get("dimensions"):
        d = preset["dimensions"]
        dims = [d["prod_l"], d["prod_w"], d["prod_h"], d["pack_l"], d["pack_w"], d["pack_h"]]
    else:
        dims = None
    empty = calculate_empty_space_ratio(*dims) if dims else {
        "empty_space_pct": 0.0, "product_vol_cm3": 0.0, "pack_vol_cm3": 0.0, "empty_vol_cm3": 0.0, "data_missing": True}

    refill = bool(matched.is_refill_system) if matched else False
    circ = calculate_circularity_score(vc, empty["empty_space_pct"], refill)
    rec = calculate_recyclability_performance(vc)

    # Carbon: virgin vs current vs PCR-at-target (same weights)
    details, tb, ta, tp = [], 0.0, 0.0, 0.0
    for c in vc:
        m, s, w, p = c["material_type"], c["sub_material"], c["weight_g"], c["evidence_pcr_percent"]
        vir, act = calculate_component_carbon(w, m, 0, s), calculate_component_carbon(w, m, p, s)
        pro = calculate_component_carbon(w, m, max(p, 35.0) if is_plastic(m, s) else p, s)
        tb, ta, tp = tb + vir, ta + act, tp + pro
        fam = MATERIAL_FAMILIES[classify_material(m, s)]
        details.append({"component_name": c["name"], "material": fam["label"], "weight_g": w,
                        "emission_factor_used": round(act / (w / 1000), 3) if w else 0.0,
                        "virgin_co2_kg": round(vir, 4), "actual_co2_kg": round(act, 4), "proposed_co2_kg": round(pro, 4),
                        "carbon_saving_potential_pct": round((act - pro) / act * 100, 1) if act else 0.0,
                        "source_reference": f"PACKIQ indicative factors {fam['ef_virgin']} / {fam['ef_recycled']} kg CO₂e/kg (virgin / recycled)",
                        "uncertainty_range": "±20% (generic factors)"})

    # Four-tier recyclability as mass shares
    def share(pred):
        return round(sum(c["weight_g"] for c, o in zip(vc, comps) if pred(c, o)) / total * 100, 1) if total else 0.0
    theo = share(lambda c, o: c["recyclability_designation"] != "Incompatible")
    coll = share(lambda c, o: o.get("accepted_in_collection", True))
    scale = share(lambda c, o: not c["contains_metal_or_disruptor"] and c["recyclability_designation"] == "Compatible"
                  and classify_material(c["material_type"], c["sub_material"]) in STREAM_FAMILIES)
    disr = [o for o in comps if o.get("contains_disruptor")]
    d4r = rec["performance_pct"]
    grade_label = f"Grade {rec['ppwr_grade']} ({d4r}% recyclable by mass)"
    recyclability = {
        "overall_grade": grade_label, "indicative_recyclass": f"Grade {rec['ppwr_grade']}",
        "theoretically_recyclable": {"status": f"{theo}% of packaging mass",
                                     "details": "Mass in materials with an established recycling technology."},
        "design_compatible_d4r": {"status": f"{d4r}% → Grade {rec['ppwr_grade']}" +
                                  (" (meets 2030 floor)" if rec["recyclable_2030"] else " (below 70% 2030 floor)"),
                                  "details": ("Disruptors: " + ", ".join(o["name"] for o in disr)) if disr
                                  else "No sorting disruptors identified in the BOM."},
        "accepted_by_local_collection": {"status": f"{coll}% of packaging mass",
                                         "details": "Mass accepted in typical EU household packaging collection."},
        "actually_recycled_at_scale": {"status": f"~{scale}% of packaging mass (estimate)",
                                       "details": "Compatible, disruptor-free mass in streams recycled at scale in the EU."},
        "sorting_barriers": [o["disruptor_reason"] for o in disr if o.get("disruptor_reason")],
        "disclaimer": "Mass-weighted engineering estimate mapped to PPWR grade bands; not an accredited certification.",
    }

    # Diagnostics — one per real issue
    cards = []
    for i, o in enumerate(disr, 1):
        fixed = [dict(c, contains_metal_or_disruptor=False, recyclability_designation="Compatible")
                 if c["name"] == o["name"] else c for c in vc]
        after = calculate_recyclability_performance(fixed)
        cards.append({
            "id": f"DIAG-VISION-D{i}", "severity": "Critical" if not rec["recyclable_2030"] else "High",
            "finding_type": "Recyclability Disruptor", "title": f"Sorting disruptor in {o['name']}",
            "affected_component": o["name"],
            "technical_explanation": o.get("disruptor_reason") or "Component combines non-separable materials.",
            "environmental_implication": "This component's mass is lost to residual waste instead of recycling.",
            "business_impact": f"Recyclability {d4r}% (Grade {rec['ppwr_grade']}); PPWR Art. 6 requires ≥70% from 2030.",
            "recommended_action": "Replace with a metal-free / mono-material equivalent.",
            "expected_improvement": f"Recyclability {d4r}% → {after['performance_pct']}% (Grade {rec['ppwr_grade']} → {after['ppwr_grade']}).",
            "required_verification": "Design-for-recycling assessment of the redesigned component.",
            "confidence": o.get("confidence", 0.8), "evidence_type": o.get("provenance", "AI inferred")})
    if decl > verf:
        aff = [o["name"] for o, c in zip(comps, vc) if c["declared_pcr_percent"] > c["evidence_pcr_percent"]]
        cards.append({
            "id": "DIAG-VISION-PCR", "severity": "High", "finding_type": "Unverified Recycled Content",
            "title": f"Declared recycled content exceeds evidence ({round(decl - verf, 1)} pts)",
            "affected_component": ", ".join(aff),
            "technical_explanation": f"{decl}% PCR declared across the pack, {verf}% verified.",
            "environmental_implication": "Recycled-content benefit cannot be substantiated.",
            "business_impact": "Only verified PCR counts for PPWR Art. 7 and on-pack claims.",
            "recommended_action": "Obtain chain-of-custody certificates (ISCC PLUS, EuCertPlast) per resin batch.",
            "expected_improvement": "Converts declared PCR into reportable PCR.",
            "required_verification": "Chain-of-custody certificate.", "confidence": 0.9, "evidence_type": "Document verified"})
    if not empty.get("data_missing") and empty["empty_space_pct"] > 40:
        es = empty["empty_space_pct"]
        cards.append({
            "id": "DIAG-VISION-MIN", "severity": "High" if es > 50 else "Medium", "finding_type": "Packaging Minimization",
            "title": f"Empty space {es}%", "affected_component": "Outer pack",
            "technical_explanation": f"Pack {empty['pack_vol_cm3']} cm³ vs product {empty['product_vol_cm3']} cm³.",
            "environmental_implication": "Excess board and transport volume.",
            "business_impact": "Above the 40% PACKIQ target" + ("; above the 50% Art. 24 maximum." if es > 50 else "."),
            "recommended_action": "Right-size the outer pack to the product contour.",
            "expected_improvement": "Lower board mass and freight volume.", "required_verification": "Updated dieline.",
            "confidence": 0.95, "evidence_type": "Document verified" if matched else "AI inferred"})
    for r in flags:
        cards.append({
            "id": "DIAG-VISION-IMG", "severity": "Medium", "finding_type": "Image Evidence",
            "title": "Very dark container colour measured in photo", "affected_component": "Primary container",
            "technical_explanation": f"{r['dark_pixel_share_pct']}% of object pixels in the {r['view']} photo are near-black.",
            "environmental_implication": "If the pigment is carbon black, NIR sorters cannot identify the polymer.",
            "business_impact": "Would count as a sorting disruptor in the recyclability grade.",
            "recommended_action": "Ask the supplier whether the masterbatch is NIR-detectable.",
            "expected_improvement": "Confirms or removes a recyclability risk.",
            "required_verification": "Masterbatch data sheet or NIR sorting test.", "confidence": 0.7,
            "evidence_type": "Visually detected"})

    # Alternatives — each simulated on this BOM
    spec = {"components": vc, "empty_space_pct": empty["empty_space_pct"], "is_refill": refill}

    def alt(aid, title, desc, changes, overrides, feas, supply, assume, rec_text=None):
        r = simulate_engineering_change(spec, {"component_overrides": overrides})
        return {"id": aid, "title": title, "description": desc, "component_changes": changes,
                "weight_change_g": r["deltas"]["delta_weight_g"], "cost_change_pct": r["deltas"]["delta_cost_pct"],
                "carbon_reduction_pct": -r["deltas"]["delta_carbon_pct"],
                "recyclability_improvement": rec_text or
                f"{r['baseline']['recyclability_performance_pct']}% → {r['modified']['recyclability_performance_pct']}% "
                f"(Grade {r['baseline']['ppwr_recyclability_grade']} → {r['modified']['ppwr_recyclability_grade']})",
                "circularity_gain": f"{r['deltas']['delta_circularity']:+.1f} points",
                "technical_feasibility": feas, "supplier_availability": supply, "assumptions": assume}

    alternatives = []
    if disr:
        alternatives.append(alt(
            "ALT-DISRUPTOR", "Mono-material replacement of disruptor components",
            "Replace " + ", ".join(o["name"] for o in disr) + " with metal-free, mono-material versions.",
            "; ".join(f"{o['name']}: {o['predicted_material']} → mono-material" for o in disr),
            {str(c["id"]): {"contains_metal_or_disruptor": False, "recyclability_designation": "Compatible"}
             for c in vc if c["contains_metal_or_disruptor"]},
            "Requires supplier qualification of the mono-material part", "Check with current component suppliers",
            "Same component weight; material price premium not modelled."))
    low = [c for c in vc if is_plastic(c["material_type"], c["sub_material"]) and c["evidence_pcr_percent"] < 35]
    if low:
        alternatives.append(alt(
            "ALT-PCR", "Raise verified recycled content to 35%",
            "Specify certified PCR resin at the PPWR Art. 7 2030 level for non-contact-sensitive plastics.",
            "; ".join(f"{c['name']}: {c['evidence_pcr_percent']:.0f}% → 35% verified PCR" for c in low),
            {str(c["id"]): {"evidence_pcr_percent": 35.0} for c in low},
            "Resin availability and colour/odour tolerance to be confirmed",
            "Certified PCR suppliers (ISCC PLUS / EuCertPlast)", "Indicative recycled-resin price applied.",
            "No change to recyclability grade"))
    prim = [c for c in vc if _role_for(c["name"]) == "Primary Container"]
    if prim:
        alternatives.append(alt(
            "ALT-LIGHTWEIGHT", "Light-weight the primary container by 10%",
            "Reduce wall thickness / base weight of the primary container by 10%.",
            "; ".join(f"{c['name']}: {c['weight_g']:g} g → {round(c['weight_g'] * 0.9, 2):g} g" for c in prim),
            {str(c["id"]): {"weight_g": round(c["weight_g"] * 0.9, 2)} for c in prim},
            "Requires drop, top-load and filling-line trials", "Current container supplier",
            "Same material and PCR content.", "No change"))

    low_conf = [o["name"] for o in comps if (o.get("confidence") or 0) < 0.9]
    checklist = [
        {"category": "Material Composition", "item": "Polymer / material confirmation",
         "status": "Needs Verification" if low_conf else "Verified",
         "description": ("Low-confidence components: " + ", ".join(low_conf)) if low_conf else "All components come from verified records.",
         "priority": "High"},
        {"category": "Regulatory Proof", "item": "Recycled-content chain of custody",
         "status": "Action Required" if decl > verf else ("Verified" if verf > 0 else "Not Applicable"),
         "description": f"{decl}% declared vs {verf}% verified.", "priority": "Critical"},
        {"category": "Recyclability", "item": "Design-for-recycling assessment",
         "status": "Action Required" if disr else "Needs Verification",
         "description": f"Estimated Grade {rec['ppwr_grade']} ({d4r}%). Confirm with a formal assessment.", "priority": "Medium"},
        {"category": "Restricted Substances", "item": "Heavy metals ≤ 100 mg/kg (PPWR Art. 5)",
         "status": "Needs Verification", "description": "Supplier declaration of conformity per component.", "priority": "High"},
    ]
    if flags:
        checklist.append({"category": "Image Evidence", "item": "NIR-detectable pigment", "status": "Needs Verification",
                          "description": "Dark container measured in photo.", "priority": "Medium"})

    db.add(AuditLog(actor_name=actor_name, action_type="VISION_AI_ASSESSMENT", entity_type="Product",
                    entity_id=matched.id if matched else 0, field_name="packaging_bom",
                    new_value=f"Vision AI analysed '{name}' ({len(comps)} components, {len(images)} images).",
                    reason="Packaging intelligence and PPWR readiness diagnostic.",
                    evidence_reference=f"{reason or 'Category benchmark'} / {stamp}"))
    db.commit()
    for o in comps:
        o.pop("_material_type", None)

    prov, conf = (("Enterprise Database", 0.99) if matched else
                  ("Preset Benchmark", 0.9) if preset else ("Category Benchmark (unverified)", 0.6))
    return {
        "status": "success", "timestamp": stamp,
        "product_identification": {
            "name": name, "brand": brand_r, "category": cat, "fill_volume_ml": vol, "barcode": code_r,
            "matched_in_database": bool(matched), "database_sku": matched.sku if matched else None,
            "match_reason": reason, "source_provenance": prov, "confidence": conf,
            "images_processed": processed, "visual_clues": clues,
            "image_analysis_method": "Pixel measurement (object box, colour quantisation, near-black share). "
                                     "Product identity comes from the text / barcode match, not from the image.",
        },
        "packaging_bill_of_materials": comps,
        "sustainability_metrics": {
            "total_packaging_weight_g": round(total, 1), "declared_pcr_pct": decl, "verified_pcr_pct": verf,
            "pcr_evidence_gap_pct": round(max(0.0, decl - verf), 1), "empty_space_ratio": empty,
            "circularity_score": circ["circularity_score"], "circularity_grade": circ["indicative_grade"],
            "recyclability_grade": grade_label, "recyclability_performance_pct": d4r,
            "carbon_footprint": {
                "virgin_baseline_co2_kg": round(tb, 4), "actual_co2_kg": round(ta, 4), "proposed_co2_kg": round(tp, 4),
                "potential_carbon_saving_pct": round((ta - tp) / ta * 100, 1) if ta else 0.0,
                "component_details": details},
        },
        "recyclability_intelligence": recyclability,
        "diagnostic_findings": cards,
        "alternative_recommendations": alternatives,
        "human_verification_checklist": checklist,
        "legal_disclaimer": "Explainable engineering estimate. Benchmark components are marked 'AI inferred' and must be "
                            "verified; this is not legal certification.",
    }


def simulate_vision(payload: Dict[str, Any]) -> Dict[str, Any]:
    comps = payload.get("components", []) or []
    dims = payload.get("dimensions") or {}
    vc = []
    for i, c in enumerate(comps):
        desig = c.get("recyclability_designation", "Compatible")
        vc.append({
            "id": i, "name": c.get("name", f"Component {i + 1}"),
            "weight_g": max(float(c.get("estimated_weight_g", c.get("weight_g", 0)) or 0), 0.0),
            "material_type": c.get("predicted_material", c.get("material_type", "")), "sub_material": None,
            "evidence_pcr_percent": min(max(float(c.get("verified_pcr_pct", c.get("pcr_percent", 0)) or 0), 0), 100),
            "recyclability_designation": "Incompatible" if desig in ("Non-Recyclable", "Incompatible") else desig,
            "contains_metal_or_disruptor": bool(c.get("contains_disruptor", False)),
        })
    keys = ("prod_l", "prod_w", "prod_h", "pack_l", "pack_w", "pack_h")
    empty = calculate_empty_space_ratio(*(float(dims.get(k) or 0) for k in keys)) if all(k in dims for k in keys) else {
        "empty_space_pct": 0.0, "product_vol_cm3": 0.0, "pack_vol_cm3": 0.0, "data_missing": True}
    circ = calculate_circularity_score(vc, empty["empty_space_pct"], bool(payload.get("is_refill_system")))
    rec = calculate_recyclability_performance(vc)
    return {
        "status": "success", "total_packaging_weight_g": round(sum(c["weight_g"] for c in vc), 1),
        "empty_space_ratio": empty, "circularity_score": circ["circularity_score"],
        "circularity_grade": f"Grade {rec['ppwr_grade']}", "indicative_grade": circ["indicative_grade"],
        "recyclability_performance_pct": rec["performance_pct"],
        "total_carbon_kg": round(sum(calculate_component_carbon(c["weight_g"], c["material_type"], c["evidence_pcr_percent"]) for c in vc), 4),
        "estimated_material_cost_eur": round(sum(calculate_component_cost(c["weight_g"], c["material_type"], c["evidence_pcr_percent"]) for c in vc), 3),
        "has_disruptor": any(c["contains_metal_or_disruptor"] for c in vc),
    }
