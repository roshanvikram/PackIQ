"""
PACKIQ AI - Backend test suite.
Runs against a fresh, temporary SQLite database seeded from scratch, so results are repeatable
and the working packiq.db is never modified.
"""
import os
import sys
import tempfile

_TMP = tempfile.mkdtemp(prefix="packiq_test_")
os.environ["DATABASE_URL"] = "sqlite:///" + os.path.join(_TMP, "test.db").replace("\\", "/")
os.environ["PACKIQ_RULESET_PATH"] = os.path.join(_TMP, "ruleset_config.json")
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from app.main import app  # noqa: E402
from app.services.calculator import (  # noqa: E402
    calculate_component_carbon, calculate_component_cost, calculate_empty_space_ratio,
    calculate_circularity_score, calculate_recyclability_performance, classify_material, is_plastic,
    simulate_engineering_change,
)

os.environ.setdefault("PACKIQ_SECRET", "test-secret")
anon = TestClient(app)
client = TestClient(app)
_signup = anon.post("/api/auth/signup", json={"name": "Test Engineer", "email": "tester@example.com",
                                             "company_name": "Test Co", "role": "Packaging Engineer",
                                             "password": "Packaging2030"})
client.headers.update({"Authorization": f"Bearer {_signup.json()['token']}"})


def _product(sku):
    return next(p for p in client.get("/api/products").json() if p["sku"] == sku)


# ---------------- calculator ----------------
@pytest.mark.parametrize("material,sub,expected", [
    ("Virgin PET", None, "PET"), ("rPET", None, "PET"), ("PP + Metal Spring", None, "PP"),
    ("Virgin HDPE", None, "HDPE"), ("Paperboard", None, "PAPER"), ("Aluminum", None, "ALUMINIUM"),
    ("Aluminium", None, "ALUMINIUM"), ("Glass", None, "GLASS"), ("Multi-material / Other", None, "MULTI"),
    ("PRINTING INK COATING", None, "MULTI"),  # must not match 'TIN' or 'PP' inside other words
])
def test_material_classification(material, sub, expected):
    assert classify_material(material, sub) == expected


def test_multi_material_plastic_detection():
    assert is_plastic("Multi-material / Other", "PE / Aluminum Foil / PE ABL Laminate")
    assert not is_plastic("Multi-material / Other", "Aluminum collar + Nitrile teat + Glass tube")


def test_carbon_blends_virgin_and_recycled():
    assert calculate_component_carbon(1000, "Virgin PET", 0) == pytest.approx(2.35)
    assert calculate_component_carbon(1000, "rPET", 100) == pytest.approx(0.72)
    assert calculate_component_carbon(1000, "PET", 50) == pytest.approx((2.35 + 0.72) / 2)


def test_cost_depends_on_material():
    assert calculate_component_cost(1000, "Glass", 0) < calculate_component_cost(1000, "Aluminium", 0)


def test_empty_space_and_missing_dimensions():
    r = calculate_empty_space_ratio(50, 50, 100, 100, 100, 100)
    assert r["empty_space_pct"] == 75.0 and r["data_missing"] is False
    assert calculate_empty_space_ratio(0, 0, 0, 70, 70, 180)["data_missing"] is True


def test_recyclability_grade_bands():
    comps = [{"name": "bottle", "weight_g": 29, "recyclability_designation": "Compatible", "contains_metal_or_disruptor": False},
             {"name": "pump", "weight_g": 12, "recyclability_designation": "Incompatible", "contains_metal_or_disruptor": True}]
    r = calculate_recyclability_performance(comps)
    assert r["performance_pct"] == pytest.approx(70.7, abs=0.1) and r["ppwr_grade"] == "C"


def test_disruptor_caps_grade_at_d():
    comps = [{"weight_g": 10, "evidence_pcr_percent": 100, "recyclability_designation": "Compatible", "contains_metal_or_disruptor": True}]
    assert calculate_circularity_score(comps, 10, True)["indicative_grade"] == "D"


def test_simulator_accepts_string_component_ids():
    spec = {"components": [{"id": 7, "weight_g": 10, "material_type": "PET", "evidence_pcr_percent": 0,
                            "recyclability_designation": "Compatible", "contains_metal_or_disruptor": False}],
            "empty_space_pct": 10, "is_refill": False}
    r = simulate_engineering_change(spec, {"component_overrides": {"7": {"evidence_pcr_percent": 100}}})
    assert r["deltas"]["delta_carbon_pct"] < -60


# ---------------- API & live recalculation ----------------
def test_root_endpoint():
    assert client.get("/").json()["platform"] == "PACKIQ AI"


def test_overview_is_consistent_with_products():
    o = client.get("/api/overview").json()
    products = client.get("/api/products").json()
    assert o["kpi_cards"]["total_products"] == len(products)
    assert sum(o["risk_distribution"].values()) == len(products)
    assert o["priority_actions"], "priority actions are built from live findings"


def test_every_product_has_a_live_assessment():
    for p in client.get("/api/products").json():
        assert p["compliance_status"] in ("Compliant", "At Risk", "Non-Compliant")
        assert p["carbon_gco2"] > 0


def test_component_edit_recalculates_score_and_resolves_finding():
    pid = _product("SKU-HC-101")["id"]
    twin = client.get(f"/api/products/{pid}").json()
    pump = next(c for c in twin["components"] if c["contains_metal_or_disruptor"])
    r = client.put(f"/api/products/{pid}/components/{pump['id']}",
                   json={"contains_metal_or_disruptor": False, "reason": "test"}).json()
    assert r["circularity_after"] > r["circularity_before"]
    codes = {f["finding_code"]: f["verification_status"] for f in
             client.get(f"/api/data-quality/findings?product_id={pid}&include_resolved=true").json()["findings"]}
    assert codes[f"DQE-DISRUPT-{pump['id']}"] == "Auto-Resolved"
    # restore → finding reopens
    client.put(f"/api/products/{pid}/components/{pump['id']}",
               json={"contains_metal_or_disruptor": True, "recyclability_designation": "Incompatible", "reason": "restore"})
    codes = {f["finding_code"]: f["verification_status"] for f in
             client.get(f"/api/data-quality/findings?product_id={pid}").json()["findings"]}
    assert codes[f"DQE-DISRUPT-{pump['id']}"] == "Pending"


def test_component_edit_validation():
    pid = _product("SKU-HC-101")["id"]
    cid = client.get(f"/api/products/{pid}").json()["components"][0]["id"]
    assert client.put(f"/api/products/{pid}/components/{cid}", json={"evidence_pcr_percent": 140}).status_code == 422
    assert client.put(f"/api/products/{pid}/components/{cid}", json={"weight_g": -3}).status_code == 422


def test_benchmark_is_measured_not_hardcoded():
    m = client.get("/api/data-quality/findings").json()["ground_truth_metrics"]
    assert m["known_planted_errors"] == 27
    assert m["detection_recall_pct"] == 100.0 and m["precision_pct"] == 100.0, (m["false_positives"], m["missed"])


def test_no_false_missing_container_findings():
    findings = client.get("/api/data-quality/findings?finding_type=Missing%20BOM%20Element").json()["findings"]
    assert findings == []  # flacon, tin, aerosol can and pots are all recognised as containers


def test_disruptor_findings_describe_actual_disruptor():
    titles = [f["title"] for f in client.get("/api/data-quality/findings?finding_type=Recycling%20Disruptor").json()["findings"]]
    assert any("Carbon Black" in t for t in titles)
    assert any("Laminate" in t for t in titles)


def test_ppwr_uses_final_regulation_and_cosmetics_target():
    pid = _product("SKU-HC-101")["id"]
    r = client.get(f"/api/ppwr/assessment?product_id={pid}").json()
    assert "2025/40" in r["ruleset"]
    art7 = next(c for c in r["assessment_cards"] if c["rule_id"] == "PPWR-ART-07-PLASTIC")
    assert "35%" in art7["title"]


def test_glass_with_non_plastic_collar_not_subject_to_plastic_target():
    pid = _product("SKU-FR-701")["id"]
    cards = client.get(f"/api/ppwr/assessment?product_id={pid}").json()["assessment_cards"]
    assert not any(c["rule_id"] == "PPWR-ART-07-PLASTIC" for c in cards)


def test_optimizer_and_timeline():
    pid = _product("SKU-HC-101")["id"]
    opt = client.post("/api/simulator/optimize", json={"product_id": pid}).json()
    assert opt["modified"]["circularity_score"] > opt["baseline"]["circularity_score"]
    assert [s["lever"] for s in opt["steps"]] == ["disruptor", "pcr"]
    tl = client.get("/api/ppwr/timeline").json()
    assert all(r["optimized_design"] >= r["current_design"] for r in tl["years"])


def test_rule_settings_roundtrip():
    before = client.get("/api/minimization").json()["non_compliant_count"]
    assert client.put("/api/settings/rules", json={"values": {"empty_space_internal_target_pct": 99}}).status_code == 422
    client.put("/api/settings/rules", json={"values": {"empty_space_internal_target_pct": 20}})
    assert client.get("/api/minimization").json()["non_compliant_count"] >= before
    client.post("/api/settings/rules/reset")
    assert client.get("/api/minimization").json()["non_compliant_count"] == before


def test_dossier_export():
    pid = _product("SKU-HC-101")["id"]
    d = client.get(f"/api/products/{pid}/dossier").json()
    assert d["bill_of_materials"] and d["ppwr_requirements"] and "audit_trail" in d


def test_vision_db_match_no_longer_crashes():
    r = client.post("/api/vision/analyze", data={"product_name": "Aura Luxe"})
    assert r.status_code == 200
    assert r.json()["product_identification"]["database_sku"] == "SKU-HC-101"


def test_vision_measures_uploaded_photo():
    from io import BytesIO
    from PIL import Image, ImageDraw
    im = Image.new("RGB", (300, 400), (245, 245, 245))
    ImageDraw.Draw(im).rectangle([110, 60, 190, 360], fill=(15, 15, 15))
    buf = BytesIO()
    im.save(buf, "PNG")
    r = client.post("/api/vision/analyze", data={"product_name": "Unknown dark bottle", "category": "Hair Care",
                                                  "image_views": '["front"]'},
                    files={"files": ("front.png", buf.getvalue(), "image/png")}).json()
    px = r["product_identification"]["images_processed"][0]["pixel_analysis"]
    assert px["dark_pixel_share_pct"] > 80 and px["object_aspect_h_w"] > 3
    assert any(c["finding_type"] == "Image Evidence" for c in r["diagnostic_findings"])


@pytest.mark.parametrize("q,intent", [
    ("which products have metal springs?", "disruptors"),
    ("Which products exceed the empty space target?", "empty_space"),
    ("recycled content gaps", "pcr"),
    ("expired supplier certificates", "suppliers"),
    ("carbon reduction opportunities", "carbon"),
    ("How many products are ready for 2030?", "readiness"),
    ("Tell me about SKU-SK-201", "product"),
    ("what is the weather", "summary"),
])
def test_assistant_routes_questions(q, intent):
    assert client.post("/api/assistant/chat", json={"query": q}).json()["intent"] == intent


def test_ingestion_rejects_rows_without_weight():
    csv = b"sku,name,component,material,weight\nSKU-T-1,Test,Bottle,PET,\nSKU-T-1,Test,Cap,PP,3.5\n"
    mapping = {"product_sku": "sku", "product_name": "name", "component_name": "component",
               "material_type": "material", "weight_g": "weight"}
    import json
    r = client.post("/api/ingest/commit", files={"file": ("t.csv", csv, "text/csv")},
                    data={"mapping_json": json.dumps(mapping)}).json()
    assert r["records_imported"] == 1 and len(r["rejected_rows"]) == 1


# ---------------- authentication ----------------
def test_api_requires_sign_in():
    assert anon.get("/api/overview").status_code == 401
    assert anon.get("/api/products", headers={"Authorization": "Bearer v1.1.9999999999.forged"}).status_code == 401
    assert anon.get("/api/public/stats").status_code == 200


def test_signup_rules():
    assert anon.post("/api/auth/signup", json={"name": "A", "email": "weak@example.com", "password": "short"}).status_code == 400
    assert anon.post("/api/auth/signup", json={"name": "A", "email": "tester@example.com", "password": "Another123"}).status_code == 409
    assert anon.post("/api/auth/signup", json={"name": "A", "email": "not-an-email", "password": "Another123"}).status_code == 400


def test_login_and_me():
    bad = anon.post("/api/auth/login", json={"email": "tester@example.com", "password": "wrongpass1"})
    assert bad.status_code == 401
    ok = anon.post("/api/auth/login", json={"email": "TESTER@example.com", "password": "Packaging2030"}).json()
    me = anon.get("/api/auth/me", headers={"Authorization": f"Bearer {ok['token']}"}).json()
    assert me["user"]["email"] == "tester@example.com"


def test_lockout_after_repeated_failures():
    anon.post("/api/auth/signup", json={"name": "Lock", "email": "lock@example.com", "password": "Lockme12345"})
    for _ in range(5):
        anon.post("/api/auth/login", json={"email": "lock@example.com", "password": "nope12345"})
    r = anon.post("/api/auth/login", json={"email": "lock@example.com", "password": "Lockme12345"})
    assert r.status_code == 429


def test_demo_personas_only():
    assert anon.post("/api/auth/demo", json={"email": "elena.rostova@lauragroup.com"}).status_code == 200
    assert anon.post("/api/auth/demo", json={"email": "tester@example.com"}).status_code == 400


def test_audit_records_signed_in_user():
    pid = _product("SKU-HC-102")["id"]
    cid = client.get(f"/api/products/{pid}").json()["components"][0]["id"]
    client.put(f"/api/products/{pid}/components/{cid}", json={"evidence_pcr_percent": 15, "reason": "audit test"})
    logs = client.get("/api/audit-logs").json()
    assert logs[0]["actor_name"].startswith("Test Engineer")


def test_password_is_hashed():
    from app.database import SessionLocal
    from app.models import User
    db = SessionLocal()
    u = db.query(User).filter(User.email == "tester@example.com").first()
    assert u.password_hash.startswith("pbkdf2_sha256$") and "Packaging2030" not in u.password_hash
    db.close()
