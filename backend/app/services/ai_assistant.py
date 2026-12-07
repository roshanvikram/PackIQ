"""
PACKIQ AI - Grounded Packaging Assistant
Answers questions only from the current database: every number in an answer is read or calculated at
question time, and the records used are returned as citations. No language model is involved, so the
assistant cannot invent facts; questions it cannot ground are answered with what it can do instead.
"""
import re
from typing import Dict, Any, List, Optional, Tuple
from sqlalchemy.orm import Session

from ..models import Product, Supplier, DataQualityFinding
from .evidence import supplier_cert_summary, certificate_state

DISCLAIMER = "> *Internal engineering assessment from PACKIQ data — not legal advice or certification.*"
SUGGESTIONS = [
    "Which products have recycling disruptors?",
    "Which products exceed the empty space target?",
    "Where are recycled content gaps against the 2030 target?",
    "Which suppliers have expired or missing certificates?",
    "What are the biggest carbon reduction opportunities?",
    "Which products are highest risk?",
    "How many products are ready for 2030?",
    "Tell me about SKU-HC-101",
]


def _a(p: Product):
    return p.assessments[-1] if p.assessments else None


def _resp(answer, citations, facts, assumptions=None, action=None, intent="general"):
    return {"answer": answer + "\n\n" + DISCLAIMER, "citations": citations, "verified_facts": facts,
            "assumptions": assumptions or [], "recommended_action": action or "", "intent": intent,
            "suggested_questions": SUGGESTIONS[:4]}


def _find_product(db: Session, q: str, product_id: Optional[int]) -> Optional[Product]:
    m = re.search(r"sku[-\s]?[a-z]{2,4}[-\s]?\d{3}", q, re.I)
    if m:
        code = re.sub(r"\s", "-", m.group(0).upper())
        p = db.query(Product).filter(Product.sku.ilike(code)).first()
        if p:
            return p
    words = [w for w in re.findall(r"[a-z0-9]+", q.lower()) if len(w) > 3]
    best, best_hits = None, 0
    for p in db.query(Product).all():
        name_words = set(re.findall(r"[a-z0-9]+", p.name.lower()))
        hits = sum(1 for w in words if w in name_words)
        if hits > best_hits:
            best, best_hits = p, hits
    if best and best_hits >= 2:
        return best
    if product_id and re.search(r"\b(this|selected|current)\s+(product|sku|pack)", q, re.I):
        return db.query(Product).filter(Product.id == product_id).first()
    return None


def _product_answer(p: Product):
    a = _a(p)
    s = (a.summary_json or {}) if a else {}
    rec = s.get("recyclability") or {}
    cards = s.get("ppwr_cards") or []
    failing = [c for c in cards if c["status"] in ("Non-Compliant", "At Risk")]
    findings = [f for f in p.findings if f.verification_status in ("Pending", "Escalated")]
    lines = [
        f"### {p.name} (`{p.sku}`)",
        f"- **Circularity:** {a.circularity_score}/100 (indicative grade {a.indicative_recyclass_grade})" if a else "- Not assessed yet",
        f"- **Recyclability:** {rec.get('performance_pct')}% by mass → PPWR grade **{rec.get('ppwr_grade')}**" if rec else "",
        f"- **Verified PCR:** {a.verified_pcr_pct}% of pack mass (declared {a.declared_pcr_pct}%)" if a else "",
        f"- **Carbon:** {a.carbon_footprint_gco2} g CO₂e/pack · {a.annual_carbon_tonnes} t/yr at {p.annual_sales_units:,} units" if a else "",
        f"- **Empty space:** {a.empty_space_ratio_pct}%" if a else "",
        f"- **PPWR 2030 readiness:** {a.compliance_status}" if a else "",
    ]
    if failing:
        lines.append("\n**Requirements not yet met:**")
        lines += [f"- {c['title']}: {c['available_info']} — {c['missing_evidence']}" for c in failing]
    if findings:
        lines.append(f"\n**Open findings ({len(findings)}):**")
        lines += [f"- [{f.severity}] {f.title}" for f in findings[:6]]
    action = failing[0]["recommended_action"] if failing else "Keep the technical documentation current."
    return _resp("\n".join(l for l in lines if l), [f"Digital twin {p.sku}", "PPWR rule engine", "Data quality findings"],
                 [f"{len(p.components)} BOM components", f"{len(findings)} open findings"], action=action, intent="product")


def _disruptors(db):
    from .data_quality import describe_disruptor
    rows = []
    for p in db.query(Product).all():
        for c in p.components:
            if c.contains_metal_or_disruptor or (c.pump_type and "metal" in c.pump_type.lower()):
                d = describe_disruptor(c)
                rec = ((_a(p).summary_json or {}).get("recyclability") or {}) if _a(p) else {}
                rows.append((p, c, d, rec))
    if not rows:
        return _resp("No components with recycling disruptors are recorded.", ["Packaging components"], [], intent="disruptors")
    lines = [f"### {len(rows)} component(s) with recycling disruptors"]
    for p, c, d, rec in rows:
        lines.append(f"- **{p.sku}** {p.name} — {c.component_name}: *{d['kind']}* ({c.sub_material or c.material_type}). "
                     f"Pack recyclability {rec.get('performance_pct')}% (grade {rec.get('ppwr_grade')}).")
    lines.append("\nDisruptor components count as 0% recyclable in the PPWR Art. 6 performance calculation.")
    return _resp("\n".join(lines), ["Packaging components", "Recyclability engine"],
                 [f"{len({p.id for p, *_ in rows})} products affected"],
                 ["Recyclability = mass share recoverable in its stream."],
                 "Use the What-If Simulator optimiser to test mono-material replacements.", "disruptors")


def _empty_space(db):
    from .assessment_engine import product_empty_space, estimate_rightsizing
    from .ppwr_rules import RULE_CONFIG
    t, legal = RULE_CONFIG["empty_space_internal_target_pct"], RULE_CONFIG["empty_space_legal_max_pct"]
    rows = []
    for p in db.query(Product).all():
        es = product_empty_space(p)
        if not es.get("data_missing") and es["empty_space_pct"] > t:
            rows.append((p, es, estimate_rightsizing(p)))
    rows.sort(key=lambda r: -r[1]["empty_space_pct"])
    if not rows:
        return _resp(f"No product exceeds the {t:.0f}% empty space target.", ["Product dimensions"], [], intent="empty_space")
    lines = [f"### {len(rows)} product(s) above the {t:.0f}% empty space target"]
    for p, es, rs in rows:
        td = rs.get("target_dims_mm") or {}
        flag = " — **above 50% legal max**" if es["empty_space_pct"] > legal else ""
        lines.append(f"- **{p.sku}** {p.name}: {es['empty_space_pct']}%{flag}. Right-size to "
                     f"{td.get('l'):g}×{td.get('w'):g}×{td.get('h'):g} mm → {rs.get('new_empty_pct')}% "
                     f"(saves ~€{(rs.get('material_saved_eur_per_unit') or 0) * (p.annual_sales_units or 0):,.0f}/yr board).")
    return _resp("\n".join(lines), ["Product & pack dimensions", "Minimisation engine"],
                 [f"Formula: (pack − product volume) / pack volume"],
                 ["Right-size = product + 4/4/6 mm clearance; board saving proportional to surface area."],
                 "Open Packaging Minimization to review proposed dimensions.", "empty_space")


def _pcr(db):
    from .ppwr_rules import pcr_target_for
    from .calculator import is_plastic
    rows = []
    for p in db.query(Product).all():
        tgt = pcr_target_for(p, p.components)
        if not tgt.get("applies"):
            continue
        pl = [c for c in p.components if is_plastic(c.material_type, c.sub_material)]
        w = sum(c.weight_g for c in pl)
        v = sum(c.weight_g * (c.evidence_pcr_percent or 0) / 100 for c in pl) / w * 100 if w else 0
        d = sum(c.weight_g * (c.declared_pcr_percent or 0) / 100 for c in pl) / w * 100 if w else 0
        if v < tgt["target_2030"]:
            rows.append((p, v, d, tgt))
    rows.sort(key=lambda r: r[1] - r[3]["target_2030"])
    lines = [f"### {len(rows)} product(s) below their 2030 recycled-content target"]
    for p, v, d, tgt in rows[:12]:
        extra = f" (declared {d:.0f}% — unverified)" if d > v + 0.05 else ""
        lines.append(f"- **{p.sku}** {p.name}: {v:.1f}% verified vs {tgt['target_2030']:.0f}% target{extra}")
    return _resp("\n".join(lines), ["Packaging components (PCR fields)", "PPWR Art. 7 rule"],
                 ["Only chain-of-custody verified PCR counts."],
                 ["Cosmetics are treated as non-contact-sensitive → 35% target for the plastic part."],
                 "Raise certified PCR with resin suppliers; secure ISCC PLUS / EuCertPlast evidence.", "pcr")


def _suppliers(db):
    lines, n = ["### Supplier certificate status (judged by expiry date)"], 0
    for s in db.query(Supplier).all():
        cs = supplier_cert_summary(s)
        issue = None
        if cs["total"] == 0:
            issue = "no certificates on file"
        elif not cs["valid"]:
            e = max(cs["expired"], key=lambda c: c.expiry_date or "") if cs["expired"] else None
            issue = f"expired {e.cert_type} ({e.expiry_date})" if e else "no valid certificate"
        elif cs["expiring"]:
            c, days = min(cs["expiring"], key=lambda x: x[1])
            issue = f"{c.cert_type} expires in {days} days ({c.expiry_date})"
        if issue:
            n += 1
            conflict = " — ⚠ marked *Verified*" if s.verification_status == "Verified" and not cs["valid"] else ""
            lines.append(f"- **{s.name}** (`{s.code}`): {issue}; supplies {len(s.components)} component(s){conflict}")
    if n == 0:
        lines.append("All suppliers have valid certificates.")
    return _resp("\n".join(lines), ["Supplier certificate registry"], [f"{n} supplier(s) need action"],
                 ["Certificates expiring within 90 days are flagged."],
                 "Request renewals through Supplier Intelligence.", "suppliers")


def _carbon(db):
    from .optimizer import optimize_product
    rows = []
    for p in db.query(Product).all():
        a = _a(p)
        if not a:
            continue
        opt = optimize_product(p)
        save_t = max(0.0, (opt["baseline"]["carbon_kgco2"] - opt["modified"]["carbon_kgco2"])) * (p.annual_sales_units or 0) / 1000
        rows.append((p, a, save_t, opt))
    total = sum(a.annual_carbon_tonnes for _, a, _, _ in rows)
    save = sum(s for _, _, s, _ in rows)
    top = sorted(rows, key=lambda r: -r[2])[:5]
    lines = [f"### Portfolio packaging carbon: {total:.1f} t CO₂e/yr",
             f"The optimiser (PCR to target, disruptor removal, right-sizing) saves **{save:.1f} t/yr** "
             f"({save / total * 100 if total else 0:.1f}%).", "", "**Largest opportunities:**"]
    for p, a, s, opt in top:
        levers = ", ".join(st["label"] for st in opt["steps"]) or "none"
        lines.append(f"- **{p.sku}** {p.name}: {a.annual_carbon_tonnes} t/yr → save {s:.2f} t/yr ({levers})")
    return _resp("\n".join(lines), ["Carbon engine (indicative cradle-to-gate factors)", "Optimiser"],
                 [f"{len(rows)} products modelled"], ["Factors are generic; replace with supplier-specific EPDs."],
                 "Open the What-If Simulator and run the optimiser per product.", "carbon")


def _risk(db):
    order = {"Non-Compliant": 0, "At Risk": 1, "Compliant": 2}
    rows = []
    for p in db.query(Product).all():
        a = _a(p)
        if a:
            crit = len([f for f in p.findings if f.severity in ("Critical", "High") and f.verification_status == "Pending"])
            rows.append((order.get(a.compliance_status, 3), -crit, -(p.annual_sales_units or 0), p, a, crit))
    rows.sort(key=lambda r: r[:3])
    lines = ["### Highest-risk products (status, open high-severity findings, volume)"]
    for _, _, _, p, a, crit in rows[:6]:
        lines.append(f"- **{p.sku}** {p.name}: {a.compliance_status}, {crit} high-severity open, "
                     f"circularity {a.circularity_score}, {p.annual_sales_units:,} units/yr")
    return _resp("\n".join(lines), ["Product assessments", "Data quality findings"], [f"{len(rows)} products ranked"],
                 action="Start with the top product in the Digital Twin.", intent="risk")


def _readiness(db):
    from .optimizer import compliance_timeline
    tl = compliance_timeline(db.query(Product).all())
    y = {r["year"]: r for r in tl["years"]}
    lines = ["### PPWR readiness by year (modelled rules)"]
    for yr in (2026, 2030, 2038, 2040):
        r = y[yr]
        lines.append(f"- **{yr}:** {r['current_design']}/{r['total']} today · {r['optimized_design']}/{r['total']} after optimisation")
    lines.append("\n" + tl["note"])
    return _resp("\n".join(lines), ["Compliance timeline engine"], [], action="Open PPWR Assessment → timeline.", intent="readiness")


def _summary(db, query):
    prods = db.query(Product).all()
    a = [x for x in (_a(p) for p in prods) if x]
    open_f = db.query(DataQualityFinding).filter(DataQualityFinding.verification_status == "Pending").count()
    status = {}
    for x in a:
        status[x.compliance_status] = status.get(x.compliance_status, 0) + 1
    lines = [f"### Portfolio summary",
             f"- {len(prods)} products · {db.query(Supplier).count()} suppliers · {open_f} findings pending review",
             f"- Average circularity {sum(x.circularity_score for x in a) / max(len(a), 1):.1f}/100",
             f"- 2030 readiness: " + ", ".join(f"{k} {v}" for k, v in status.items()),
             "", f"I could not match *\"{query}\"* to a specific topic. I can answer questions such as:"]
    lines += [f"- {s}" for s in SUGGESTIONS]
    return _resp("\n".join(lines), ["Live database"], [f"{len(prods)} products registered"], intent="summary")


INTENTS: List[Tuple[str, Any]] = [
    (r"disrupt|spring|metal|carbon[\s-]?black|laminate|recyclab|sorting|d4r|mono[\s-]?material", _disruptors),
    (r"empty[\s-]?space|carton|oversiz|right[\s-]?siz|minimi[sz]", _empty_space),
    (r"\bpcr\b|recycled[\s-]?content|post[\s-]?consumer|chain[\s-]?of[\s-]?custody|green[\s-]?claim", _pcr),
    (r"supplier|certificat|iscc|expir|vendor", _suppliers),
    (r"carbon|co2|co₂|emission|footprint|climate", _carbon),
    (r"ready|readiness|2030|2038|2040|timeline|how many.*compliant", _readiness),
    (r"risk|worst|priorit|urgent|flagged|focus|first", _risk),
]


def query_ai_assistant(db: Session, query: str, product_id: int = None) -> Dict[str, Any]:
    q = (query or "").strip()
    prod = _find_product(db, q, product_id)
    if prod:
        return _product_answer(prod)
    for pattern, handler in INTENTS:
        if re.search(pattern, q, re.I):
            return handler(db)
    return _summary(db, q)
