import sys
import os
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import SessionLocal
from app.models import Product, PackagingComponent, Supplier, DataQualityFinding, ProductAssessment
from app.services.calculator import calculate_empty_space_ratio, calculate_circularity_score
from app.services.ai_assistant import query_ai_assistant

def test_database_and_services():
    db = SessionLocal()
    try:
        prods = db.query(Product).all()
        print(f"Products count: {len(prods)}")
        assert len(prods) == 20

        suppliers = db.query(Supplier).all()
        print(f"Suppliers count: {len(suppliers)}")
        assert len(suppliers) == 8

        findings = db.query(DataQualityFinding).all()
        print(f"Findings count: {len(findings)}")
        assert len(findings) > 0

        # Test empty space ratio
        empty = calculate_empty_space_ratio(60, 60, 160, 70, 70, 180)
        print(f"Empty space calculation: {empty}")
        assert empty["empty_space_pct"] > 30.0

        # Test circularity score
        comps = [
            {"weight_g": 30.0, "material_type": "rPET", "evidence_pcr_percent": 100.0, "recyclability_designation": "Compatible", "contains_metal_or_disruptor": False},
            {"weight_g": 5.0, "material_type": "rPP", "evidence_pcr_percent": 50.0, "recyclability_designation": "Compatible", "contains_metal_or_disruptor": False}
        ]
        circ = calculate_circularity_score(comps, 15.0, False)
        print(f"Circularity calculation: {circ}")
        assert circ["circularity_score"] >= 80.0

        # Test AI assistant query
        ai_res = query_ai_assistant(db, "Why is this product flagged?", product_id=1)
        print(f"AI assistant response keys: {list(ai_res.keys())}")
        assert "answer" in ai_res
        assert len(ai_res["citations"]) > 0

        print("ALL BACKEND INTEGRATION TESTS PASSED!")
    finally:
        db.close()

if __name__ == "__main__":
    test_database_and_services()

