"""
PACKIQ AI - Demonstration & Synthetic Dataset Generator
Creates 20 realistic personal care and cosmetics products with packaging BOMs,
8 suppliers with certificates, planted data quality errors for ground-truth testing,
initial assessment metrics, and 2026-2030 compliance roadmap actions.
"""
from datetime import datetime
from sqlalchemy.orm import Session
from ..models import (
    Organization, User, Supplier, Certificate, Product, PackagingComponent,
    SourceDocument, DataQualityFinding, ProductAssessment, EngineeringScenario,
    RoadmapAction, AuditLog
)
from .calculator import (
    calculate_component_carbon, calculate_empty_space_ratio, calculate_circularity_score
)
from .data_quality import analyze_data_quality

def seed_database(db: Session):
    """Populates the database with realistic enterprise cosmetics packaging data."""
    # Check if already seeded
    if db.query(Product).count() > 0:
        return

    # 1. Create Organization & Users
    org = Organization(name="L'Aura Group Brands International", sector="Cosmetics & Personal Care")
    db.add(org)
    db.flush()

    user1 = User(org_id=org.id, name="Elena Rostova", email="elena.rostova@lauragroup.com", role="Packaging Lead")
    user2 = User(org_id=org.id, name="Marcus Vance", email="marcus.vance@lauragroup.com", role="Compliance Officer")
    user3 = User(org_id=org.id, name="Sophie Chen", email="sophie.chen@lauragroup.com", role="Sustainability Data Scientist")
    db.add_all([user1, user2, user3])
    db.flush()

    # 2. Create 8 Suppliers
    suppliers_data = [
        {
            "name": "EcoPack Polymer Solutions", "code": "SUP-ECO-01", "contact_name": "Jean-Marc Dupont",
            "email": "jdupont@ecopack.eu", "country": "France", "risk_tier": "Low", "overall_score": 92.5,
            "verification_status": "Verified", "notes": "Primary supplier of rPET and mono-material polyolefin preforms."
        },
        {
            "name": "AlphaPlast Moulding AG", "code": "SUP-ALP-02", "contact_name": "Klaus Weber",
            "email": "k.weber@alphaplast.de", "country": "Germany", "risk_tier": "Medium", "overall_score": 78.0,
            "verification_status": "Action Required", "notes": "Supplies PP closures and dispensing pumps. Expired ISCC PLUS certificate."
        },
        {
            "name": "Nordic Glassworks AB", "code": "SUP-NOR-03", "contact_name": "Astrid Lindholm",
            "email": "astrid@nordicglass.se", "country": "Sweden", "risk_tier": "Low", "overall_score": 95.0,
            "verification_status": "Verified", "notes": "Specialist in lightweighted flint glass bottles with 60% cullet."
        },
        {
            "name": "Alpine Closures & Caps Ltd", "code": "SUP-CLO-04", "contact_name": "Matteo Bianchi",
            "email": "matteo@alpinecaps.it", "country": "Italy", "risk_tier": "Low", "overall_score": 88.0,
            "verification_status": "Verified", "notes": "Supplies aluminum and mono-PP overcaps and droppers."
        },
        {
            "name": "GreenFiber Box Packaging Corp", "code": "SUP-GFB-05", "contact_name": "Hannah Moore",
            "email": "hannah@greenfiber.co.uk", "country": "United Kingdom", "risk_tier": "Low", "overall_score": 91.0,
            "verification_status": "Verified", "notes": "FSC-certified folding cartons and corrugated transport packaging."
        },
        {
            "name": "BioPolymer Tech SL", "code": "SUP-BIO-06", "contact_name": "Carlos Mendez",
            "email": "cmendez@biopolymer.es", "country": "Spain", "risk_tier": "High", "overall_score": 62.0,
            "verification_status": "Pending", "notes": "Supplies injection moulded cosmetic jars. Missing QA & environmental certs."
        },
        {
            "name": "LuxPump Dispensing Systems", "code": "SUP-LUX-07", "contact_name": "Olivier Martin",
            "email": "omartin@luxpump.com", "country": "France", "risk_tier": "High", "overall_score": 69.5,
            "verification_status": "Action Required", "notes": "Produces high-output lotion pumps with legacy metal springs."
        },
        {
            "name": "EuroCaps Injection Ltd", "code": "SUP-EUR-08", "contact_name": "Liam Byrne",
            "email": "lbyrne@eurocaps.ie", "country": "Ireland", "risk_tier": "Low", "overall_score": 86.0,
            "verification_status": "Verified", "notes": "Specialist in tamper-evident HDPE and PP flip-top caps."
        }
    ]

    suppliers = {}
    for s_info in suppliers_data:
        supp = Supplier(**s_info)
        db.add(supp)
        db.flush()
        suppliers[supp.code] = supp

    # 3. Create Certificates (including intentional expired ones)
    certs_data = [
        # EcoPack: Active ISCC PLUS & EuCertPlast
        {"supplier_id": suppliers["SUP-ECO-01"].id, "cert_type": "ISCC PLUS", "cert_number": "ISCC-PLUS-Cert-DE100-20240182", "issuing_body": "TÜV Rheinland", "issue_date": "2024-05-10", "expiry_date": "2027-05-09", "status": "Active", "scope": "Mechanical rPET flakes and pellets 100% PCR"},
        {"supplier_id": suppliers["SUP-ECO-01"].id, "cert_type": "EuCertPlast", "cert_number": "ECP-2024-0491", "issuing_body": "DEKRA", "issue_date": "2024-06-01", "expiry_date": "2027-05-31", "status": "Active", "scope": "Post-consumer plastic recycler audit"},
        
        # AlphaPlast: Expired ISCC PLUS (PLANTED ERROR)
        {"supplier_id": suppliers["SUP-ALP-02"].id, "cert_type": "ISCC PLUS", "cert_number": "ISCC-PLUS-Cert-DE105-20230114", "issuing_body": "DQS GmbH", "issue_date": "2023-03-16", "expiry_date": "2026-03-15", "status": "Expired", "scope": "Mass balance chemical recycling PP resin"},
        
        # Nordic Glass: Active ISO 14001 & Recycled Content CoC
        {"supplier_id": suppliers["SUP-NOR-03"].id, "cert_type": "ISO 14001", "cert_number": "ISO14001-SE-2024-883", "issuing_body": "Bureau Veritas", "issue_date": "2024-01-15", "expiry_date": "2027-01-14", "status": "Active", "scope": "Environmental Management for Container Glass"},
        
        # GreenFiber: Active FSC Chain of Custody
        {"supplier_id": suppliers["SUP-GFB-05"].id, "cert_type": "FSC CoC", "cert_number": "FSC-C149204", "issuing_body": "SGS", "issue_date": "2024-02-20", "expiry_date": "2029-02-19", "status": "Active", "scope": "FSC Mix Paperboard and folding cartons"},

        # Alpine Closures: Active ISO 9001 & ISO 14001
        {"supplier_id": suppliers["SUP-CLO-04"].id, "cert_type": "ISO 14001", "cert_number": "ISO14001-IT-55910", "issuing_body": "DNV", "issue_date": "2024-04-10", "expiry_date": "2027-04-09", "status": "Active", "scope": "Manufacturing of aluminum cosmetic closures"},

        # LuxPump: Expired ISO 14001
        {"supplier_id": suppliers["SUP-LUX-07"].id, "cert_type": "ISO 14001", "cert_number": "ISO14001-FR-11203", "issuing_body": "AFNOR", "issue_date": "2022-09-01", "expiry_date": "2025-08-31", "status": "Expired", "scope": "Precision dispensing pump assembly"}
        # Note: BioPolymer Tech (SUP-BIO-06) intentionally has NO certificates registered! (PLANTED ERROR)
    ]

    for c_info in certs_data:
        cert = Certificate(**c_info)
        db.add(cert)
    db.flush()

    # 4. Create 20 Realistic Personal Care & Cosmetics Products
    products_master = [
        {
            "sku": "SKU-HC-101", "name": "Aura Luxe Premium Shampoo 250ml", "category": "Haircare",
            "fill_volume_ml": 250.0, "net_weight_g": 250.0,
            "product_length_mm": 60.0, "product_width_mm": 60.0, "product_height_mm": 175.0,
            "pack_length_mm": 66.0, "pack_width_mm": 66.0, "pack_height_mm": 182.0,
            "is_refill_system": False, "annual_sales_units": 450000,
            "components": [
                {"name": "Bottle Body", "role": "Primary", "material": "Virgin PET", "sub": "Clear Virgin PET Preform", "weight_g": 28.5, "erp_weight_g": 26.0, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-ECO-01", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Supplier TDS v2.1 vs SAP 26.0g"},
                {"name": "Pump Dispenser", "role": "Primary", "material": "PP + Metal Spring", "sub": "PP Collar + 316 Stainless Spring", "weight_g": 12.0, "erp_weight_g": 12.0, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-LUX-07", "desig": "Incompatible", "disruptor": True, "pump": "Standard Metal Spring", "source": "BOM Spec Lux-28410"},
                {"name": "Wrap Label", "role": "Primary", "material": "PP", "sub": "Oriented PP Clear Film Label", "weight_g": 0.8, "erp_weight_g": 0.8, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-ECO-01", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Artwork Doc L-101"}
            ]
        },
        {
            "sku": "SKU-HC-102", "name": "Aura Luxe Restorative Conditioner 250ml", "category": "Haircare",
            "fill_volume_ml": 250.0, "net_weight_g": 250.0,
            "product_length_mm": 55.0, "product_width_mm": 55.0, "product_height_mm": 185.0,
            "pack_length_mm": 62.0, "pack_width_mm": 62.0, "pack_height_mm": 192.0,
            "is_refill_system": True, "annual_sales_units": 380000,
            "components": [
                {"name": "Extruded Tube", "role": "Primary", "material": "rHDPE", "sub": "Mono-layer HDPE with claimed PCR", "weight_g": 22.0, "erp_weight_g": 22.0, "pcr_decl": 50.0, "pcr_evid": 15.0, "supp": "SUP-ALP-02", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Supplier Invoice Dec (CoC gap)"},
                {"name": "Flip-top Cap", "role": "Primary", "material": "Virgin PP", "sub": "Mono-PP Dispenser Cap", "weight_g": 6.5, "erp_weight_g": 6.5, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-EUR-08", "desig": "Compatible", "disruptor": False, "pump": None, "source": "EuroCaps Spec Sheet"}
            ]
        },
        {
            "sku": "SKU-SK-201", "name": "Hydra-Boost Intensive Facial Serum 30ml", "category": "Skincare",
            "fill_volume_ml": 30.0, "net_weight_g": 30.0,
            "product_length_mm": 32.0, "product_width_mm": 32.0, "product_height_mm": 95.0,
            "pack_length_mm": 65.0, "pack_width_mm": 65.0, "pack_height_mm": 145.0, # Excessive empty space (PLANTED ERROR)
            "is_refill_system": False, "annual_sales_units": 220000,
            "components": [
                {"name": "Glass Dropper Bottle", "role": "Primary", "material": "Glass", "sub": "Type III Flint Molded Glass", "weight_g": 48.0, "erp_weight_g": 48.0, "pcr_decl": 40.0, "pcr_evid": 40.0, "supp": "SUP-NOR-03", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Nordic Glass Batch 882"},
                {"name": "Pipette Dropper Collar & Teat", "role": "Primary", "material": "Multi-material / Other", "sub": "Aluminum collar + Nitrile teat + Glass tube", "weight_g": 8.5, "erp_weight_g": 8.5, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-CLO-04", "desig": "Limited", "disruptor": False, "pump": None, "source": "Alpine Spec D-30"},
                {"name": "Secondary Folding Carton", "role": "Secondary", "material": "Paperboard", "sub": "Virgin Bleached Kraft Cardboard 350gsm", "weight_g": 18.0, "erp_weight_g": 18.0, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-GFB-05", "desig": "Compatible", "disruptor": False, "pump": None, "source": "GreenFiber Box Cad 10"}
            ]
        },
        {
            "sku": "SKU-SK-202", "name": "Cellular Anti-Aging Night Cream 50ml", "category": "Skincare",
            "fill_volume_ml": 50.0, "net_weight_g": 50.0,
            "product_length_mm": 64.0, "product_width_mm": 64.0, "product_height_mm": 52.0,
            "pack_length_mm": 70.0, "pack_width_mm": 70.0, "pack_height_mm": 60.0,
            "is_refill_system": True, "annual_sales_units": 175000,
            "components": [
                {"name": "Outer Glass Jar", "role": "Primary", "material": "Glass", "sub": "Flint Cosmetic Jar (Heavy base)", "weight_g": 110.0, "erp_weight_g": 110.0, "pcr_decl": 50.0, "pcr_evid": 50.0, "supp": "SUP-NOR-03", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Nordic Glass Cert"},
                {"name": "Inner PP Refill Pod", "role": "Primary", "material": "Virgin PP", "sub": "Thin-wall thermoformed PP refill pod", "weight_g": 6.8, "erp_weight_g": 6.8, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-ALP-02", "desig": "Compatible", "disruptor": False, "pump": None, "source": "AlphaPlast Tech Sheet"},
                {"name": "Screw Closure & Shive", "role": "Primary", "material": "Virgin PP", "sub": "Injection molded PP lid with EPE liner", "weight_g": 14.0, "erp_weight_g": 14.0, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-ALP-02", "desig": "Compatible", "disruptor": False, "pump": None, "source": "AlphaPlast Lid 64mm"}
            ]
        },
        {
            "sku": "SKU-BC-301", "name": "Botanical Revitalizing Body Wash 500ml", "category": "Bodycare",
            "fill_volume_ml": 500.0, "net_weight_g": 500.0,
            "product_length_mm": 74.0, "product_width_mm": 74.0, "product_height_mm": 210.0,
            "pack_length_mm": 78.0, "pack_width_mm": 78.0, "pack_height_mm": 215.0,
            "is_refill_system": False, "annual_sales_units": 520000,
            "components": [
                {"name": "Boston Round Bottle", "role": "Primary", "material": "rHDPE", "sub": "Natural Recycled HDPE Bottle", "weight_g": 38.0, "erp_weight_g": 38.0, "pcr_decl": 30.0, "pcr_evid": 0.0, "supp": "SUP-ECO-01", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Supplier Invoice (Missing CoC)"},
                {"name": "High Output Lotion Pump", "role": "Primary", "material": "PP + Metal Spring", "sub": "PP Housing + 304 Stainless Spring", "weight_g": 16.5, "erp_weight_g": 16.5, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-LUX-07", "desig": "Incompatible", "disruptor": True, "pump": "Standard Metal Spring", "source": "LuxPump BOM 500"},
                {"name": "Self-Adhesive Label", "role": "Primary", "material": "Virgin PP", "sub": "Clear adhesive PE/PP label", "weight_g": 1.2, "erp_weight_g": 1.2, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-ECO-01", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Artwork Doc L-301"}
            ]
        },
        {
            "sku": "SKU-SK-203", "name": "Clarifying Gentle Face Cleanser 150ml", "category": "Skincare",
            "fill_volume_ml": 150.0, "net_weight_g": 150.0,
            "product_length_mm": 48.0, "product_width_mm": 48.0, "product_height_mm": 160.0,
            "pack_length_mm": 54.0, "pack_width_mm": 54.0, "pack_height_mm": 168.0,
            "is_refill_system": False, "annual_sales_units": 310000,
            "components": [
                {"name": "Flexible Squeeze Tube", "role": "Primary", "material": "Virgin HDPE", "sub": "Mono-material HDPE Tube sleeve", "weight_g": 15.0, "erp_weight_g": 15.0, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-ALP-02", "desig": "Compatible", "disruptor": False, "pump": None, "source": "AlphaPlast Spec Tube-150"},
                {"name": "Flip-top Cap", "role": "Primary", "material": "Virgin PP", "sub": "PP Flip-top cap with orifice", "weight_g": 5.8, "erp_weight_g": 4.2, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-EUR-08", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Supplier weighing ticket 5.8g vs SAP 4.2g"}
            ]
        },
        {
            "sku": "SKU-SC-401", "name": "Daily Mineral Sunscreen SPF50 75ml", "category": "Suncare",
            "fill_volume_ml": 75.0, "net_weight_g": 75.0,
            "product_length_mm": 42.0, "product_width_mm": 30.0, "product_height_mm": 135.0,
            "pack_length_mm": 46.0, "pack_width_mm": 34.0, "pack_height_mm": 142.0,
            "is_refill_system": False, "annual_sales_units": 260000,
            "components": [
                {"name": "Barrier Tube", "role": "Primary", "material": "Multi-material / Other", "sub": "PE / Aluminum Foil / PE ABL Laminate", "weight_g": 11.5, "erp_weight_g": 11.5, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-ALP-02", "desig": "Incompatible", "disruptor": True, "pump": None, "source": "Supplier Laminate Spec (Non-separable foil)"},
                {"name": "Dispensing Cap", "role": "Primary", "material": "Virgin PP", "sub": "PP Octagonal closure", "weight_g": 3.8, "erp_weight_g": 3.8, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-EUR-08", "desig": "Compatible", "disruptor": False, "pump": None, "source": "EuroCaps Spec"}
            ]
        },
        {
            "sku": "SKU-HC-103", "name": "Nourishing Avocado Hair Mask 200ml", "category": "Haircare",
            "fill_volume_ml": 200.0, "net_weight_g": 200.0,
            "product_length_mm": 80.0, "product_width_mm": 80.0, "product_height_mm": 68.0,
            "pack_length_mm": 85.0, "pack_width_mm": 85.0, "pack_height_mm": 72.0,
            "is_refill_system": False, "annual_sales_units": 190000,
            "components": [
                {"name": "Wide-mouth Jar", "role": "Primary", "material": "Virgin PP", "sub": "PP Double wall cosmetic jar", "weight_g": 32.0, "erp_weight_g": 32.0, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-BIO-06", "desig": "Compatible", "disruptor": False, "pump": None, "source": "BioPolymer Tech (Missing Certs)"},
                {"name": "Jar Lid & Wad", "role": "Primary", "material": "Virgin PP", "sub": "PP Ribbed lid with foam liner", "weight_g": 14.5, "erp_weight_g": 14.5, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-BIO-06", "desig": "Compatible", "disruptor": False, "pump": None, "source": "BioPolymer Tech (Missing Certs)"}
            ]
        },
        {
            "sku": "SKU-SK-204", "name": "Micellar Gentle Cleansing Water 400ml", "category": "Skincare",
            "fill_volume_ml": 400.0, "net_weight_g": 400.0,
            "product_length_mm": 68.0, "product_width_mm": 68.0, "product_height_mm": 190.0,
            "pack_length_mm": 72.0, "pack_width_mm": 72.0, "pack_height_mm": 195.0,
            "is_refill_system": False, "annual_sales_units": 410000,
            "components": [
                {"name": "Dark Green PET Bottle", "role": "Primary", "material": "Virgin PET", "sub": "Opaque Forest Green PET Bottle (Carbon Black)", "weight_g": 31.0, "erp_weight_g": 31.0, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-ECO-01", "desig": "Incompatible", "disruptor": True, "pump": None, "source": "BOM Color Spec #004411 (NIR un-sortable)"},
                {"name": "Disc Top Cap", "role": "Primary", "material": "Virgin PP", "sub": "PP Disc-top cap", "weight_g": 5.5, "erp_weight_g": 5.5, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-EUR-08", "desig": "Compatible", "disruptor": False, "pump": None, "source": "EuroCaps Spec"}
            ]
        },
        {
            "sku": "SKU-FR-701", "name": "Signature Luxury Eau de Parfum 100ml", "category": "Fragrance",
            "fill_volume_ml": 100.0, "net_weight_g": 90.0,
            "product_length_mm": 58.0, "product_width_mm": 45.0, "product_height_mm": 125.0,
            "pack_length_mm": 95.0, "pack_width_mm": 80.0, "pack_height_mm": 165.0, # 68% empty space in luxury box
            "is_refill_system": True, "annual_sales_units": 85000,
            "components": [
                {"name": "Extra Heavy Glass Flacon", "role": "Primary", "material": "Glass", "sub": "Premium flint glass bottle (thick base)", "weight_g": 215.0, "erp_weight_g": 185.0, "pcr_decl": 20.0, "pcr_evid": 20.0, "supp": "SUP-NOR-03", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Weighing slip 215g vs ERP 185g"},
                {"name": "Crimpless Screw Atomizer", "role": "Primary", "material": "Aluminum", "sub": "Removable threaded aluminum pump", "weight_g": 4.5, "erp_weight_g": 4.5, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-CLO-04", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Alpine Screw Pump SP-15"},
                {"name": "Heavy Zamak Overcap", "role": "Primary", "material": "Multi-material / Other", "sub": "Electroplated Zinc-Aluminum alloy cap", "weight_g": 42.0, "erp_weight_g": 42.0, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-CLO-04", "desig": "Limited", "disruptor": False, "pump": None, "source": "Alpine Zamak-09"},
                {"name": "Luxury Gift Outer Box", "role": "Secondary", "material": "Paperboard", "sub": "Rigid board wrapped box + velvet EVA insert", "weight_g": 85.0, "erp_weight_g": 85.0, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-GFB-05", "desig": "Limited", "disruptor": False, "pump": None, "source": "GreenFiber Luxury Pack"}
            ]
        },
        # 10 Additional realistic personal care products to make total 20
        {
            "sku": "SKU-SK-205", "name": "Vitamin C Radiance Oil 30ml", "category": "Skincare",
            "fill_volume_ml": 30.0, "net_weight_g": 28.0,
            "product_length_mm": 32.0, "product_width_mm": 32.0, "product_height_mm": 88.0,
            "pack_length_mm": 36.0, "pack_width_mm": 36.0, "pack_height_mm": 94.0,
            "is_refill_system": False, "annual_sales_units": 140000,
            "components": [
                {"name": "Amber Glass Dropper Bottle", "role": "Primary", "material": "Glass", "sub": "Amber UV-protective glass", "weight_g": 42.0, "erp_weight_g": 42.0, "pcr_decl": 45.0, "pcr_evid": 45.0, "supp": "SUP-NOR-03", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Nordic Glass Spec"},
                {"name": "Dropper Assembly", "role": "Primary", "material": "PP", "sub": "Mono-PP Dropper collar", "weight_g": 6.0, "erp_weight_g": 6.0, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-CLO-04", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Alpine Spec"}
            ]
        },
        {
            "sku": "SKU-HC-104", "name": "Rebalancing Scalp Scrub 180ml", "category": "Haircare",
            "fill_volume_ml": 180.0, "net_weight_g": 180.0,
            "product_length_mm": 75.0, "product_width_mm": 75.0, "product_height_mm": 60.0,
            "pack_length_mm": 78.0, "pack_width_mm": 78.0, "pack_height_mm": 64.0,
            "is_refill_system": False, "annual_sales_units": 165000,
            "components": [
                {"name": "PP Jar", "role": "Primary", "material": "rPP", "sub": "50% PCR Post-Consumer PP Jar", "weight_g": 26.0, "erp_weight_g": 26.0, "pcr_decl": 50.0, "pcr_evid": 50.0, "supp": "SUP-ECO-01", "desig": "Compatible", "disruptor": False, "pump": None, "source": "EcoPack ISCC Cert"},
                {"name": "PP Cap", "role": "Primary", "material": "rPP", "sub": "Mono-PP Ribbed Lid", "weight_g": 10.0, "erp_weight_g": 10.0, "pcr_decl": 50.0, "pcr_evid": 50.0, "supp": "SUP-ECO-01", "desig": "Compatible", "disruptor": False, "pump": None, "source": "EcoPack ISCC Cert"}
            ]
        },
        {
            "sku": "SKU-BC-302", "name": "Ultra-Rich Shea Body Butter 250ml", "category": "Bodycare",
            "fill_volume_ml": 250.0, "net_weight_g": 240.0,
            "product_length_mm": 90.0, "product_width_mm": 90.0, "product_height_mm": 55.0,
            "pack_length_mm": 94.0, "pack_width_mm": 94.0, "pack_height_mm": 60.0,
            "is_refill_system": True, "annual_sales_units": 290000,
            "components": [
                {"name": "Aluminum Tin Base", "role": "Primary", "material": "Aluminum", "sub": "Seamless drawn aluminum can", "weight_g": 24.0, "erp_weight_g": 24.0, "pcr_decl": 80.0, "pcr_evid": 80.0, "supp": "SUP-CLO-04", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Alpine Cert Al-80"},
                {"name": "Screw Aluminum Lid", "role": "Primary", "material": "Aluminum", "sub": "Threaded aluminum cover with EPE seal", "weight_g": 11.0, "erp_weight_g": 11.0, "pcr_decl": 80.0, "pcr_evid": 80.0, "supp": "SUP-CLO-04", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Alpine Cert Al-80"}
            ]
        },
        {
            "sku": "SKU-HC-105", "name": "Volumizing Dry Shampoo Aerosol 150ml", "category": "Haircare",
            "fill_volume_ml": 150.0, "net_weight_g": 95.0,
            "product_length_mm": 45.0, "product_width_mm": 45.0, "product_height_mm": 170.0,
            "pack_length_mm": 48.0, "pack_width_mm": 48.0, "pack_height_mm": 175.0,
            "is_refill_system": False, "annual_sales_units": 330000,
            "components": [
                {"name": "Monobloc Aerosol Can", "role": "Primary", "material": "Aluminum", "sub": "Extruded aluminum can 100% recyclable", "weight_g": 19.5, "erp_weight_g": 19.5, "pcr_decl": 25.0, "pcr_evid": 25.0, "supp": "SUP-CLO-04", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Alpine Tech Sheet"},
                {"name": "Actuator & Overcap", "role": "Primary", "material": "Virgin PP", "sub": "Polypropylene actuator button and cap", "weight_g": 4.2, "erp_weight_g": 4.2, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-EUR-08", "desig": "Compatible", "disruptor": False, "pump": None, "source": "EuroCaps Spec"}
            ]
        },
        {
            "sku": "SKU-SK-206", "name": "Gentle Exfoliating Toner 200ml", "category": "Skincare",
            "fill_volume_ml": 200.0, "net_weight_g": 200.0,
            "product_length_mm": 52.0, "product_width_mm": 52.0, "product_height_mm": 155.0,
            "pack_length_mm": 56.0, "pack_width_mm": 56.0, "pack_height_mm": 160.0,
            "is_refill_system": False, "annual_sales_units": 240000,
            "components": [
                {"name": "Clear rPET Bottle", "role": "Primary", "material": "rPET", "sub": "100% Food-grade PCR PET bottle", "weight_g": 22.0, "erp_weight_g": 22.0, "pcr_decl": 100.0, "pcr_evid": 100.0, "supp": "SUP-ECO-01", "desig": "Compatible", "disruptor": False, "pump": None, "source": "EcoPack ISCC PLUS Cert"},
                {"name": "PP Flip-cap", "role": "Primary", "material": "rPP", "sub": "Recycled PP flip closure", "weight_g": 4.8, "erp_weight_g": 4.8, "pcr_decl": 50.0, "pcr_evid": 50.0, "supp": "SUP-ECO-01", "desig": "Compatible", "disruptor": False, "pump": None, "source": "EcoPack Cert"}
            ]
        },
        {
            "sku": "SKU-BC-303", "name": "Repairing Hand & Nail Balm 75ml", "category": "Bodycare",
            "fill_volume_ml": 75.0, "net_weight_g": 75.0,
            "product_length_mm": 40.0, "product_width_mm": 26.0, "product_height_mm": 130.0,
            "pack_length_mm": 44.0, "pack_width_mm": 30.0, "pack_height_mm": 135.0,
            "is_refill_system": False, "annual_sales_units": 280000,
            "components": [
                {"name": "Pure Aluminum Tube", "role": "Primary", "material": "Aluminum", "sub": "Collapsible aluminum tube (internal lacquer)", "weight_g": 7.2, "erp_weight_g": 7.2, "pcr_decl": 95.0, "pcr_evid": 95.0, "supp": "SUP-CLO-04", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Alpine Recycled CoC"},
                {"name": "Octagonal PP Cap", "role": "Primary", "material": "Virgin PP", "sub": "Threaded cap with puncture tip", "weight_g": 2.1, "erp_weight_g": 2.1, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-EUR-08", "desig": "Compatible", "disruptor": False, "pump": None, "source": "EuroCaps Spec"}
            ]
        },
        {
            "sku": "SKU-SK-207", "name": "Purifying French Clay Mask 100ml", "category": "Skincare",
            "fill_volume_ml": 100.0, "net_weight_g": 120.0,
            "product_length_mm": 62.0, "product_width_mm": 62.0, "product_height_mm": 50.0,
            "pack_length_mm": 66.0, "pack_width_mm": 66.0, "pack_height_mm": 54.0,
            "is_refill_system": False, "annual_sales_units": 150000,
            "components": [
                {"name": "Recycled Glass Pot", "role": "Primary", "material": "Glass", "sub": "Green flint glass pot with 55% cullet", "weight_g": 85.0, "erp_weight_g": 85.0, "pcr_decl": 55.0, "pcr_evid": 55.0, "supp": "SUP-NOR-03", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Nordic Glass Cert"},
                {"name": "Metal Screw Cap", "role": "Primary", "material": "Aluminum", "sub": "Tinplate/aluminum lacquered closure", "weight_g": 7.5, "erp_weight_g": 7.5, "pcr_decl": 40.0, "pcr_evid": 40.0, "supp": "SUP-CLO-04", "desig": "Compatible", "disruptor": False, "pump": None, "source": "Alpine Cert"}
            ]
        },
        {
            "sku": "SKU-SK-208", "name": "Calming Cica Gel Moisturizer 60ml", "category": "Skincare",
            "fill_volume_ml": 60.0, "net_weight_g": 60.0,
            "product_length_mm": 44.0, "product_width_mm": 44.0, "product_height_mm": 120.0,
            "pack_length_mm": 48.0, "pack_width_mm": 48.0, "pack_height_mm": 126.0,
            "is_refill_system": True, "annual_sales_units": 210000,
            "components": [
                {"name": "Airless Bottle Base", "role": "Primary", "material": "Virgin PP", "sub": "Mono-material PP airless system", "weight_g": 18.0, "erp_weight_g": 18.0, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-ALP-02", "desig": "Compatible", "disruptor": False, "pump": "All-Polyolefin", "source": "AlphaPlast Airless Mono"},
                {"name": "Airless PP Pump", "role": "Primary", "material": "Virgin PP", "sub": "100% Polyolefin metal-free pump", "weight_g": 8.5, "erp_weight_g": 8.5, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-ALP-02", "desig": "Compatible", "disruptor": False, "pump": "All-Polyolefin", "source": "AlphaPlast Airless Mono"}
            ]
        },
        {
            "sku": "SKU-SK-209", "name": "Refreshing Peptide Eye Gel 15ml", "category": "Skincare",
            "fill_volume_ml": 15.0, "net_weight_g": 15.0,
            "product_length_mm": 22.0, "product_width_mm": 22.0, "product_height_mm": 115.0,
            "pack_length_mm": 26.0, "pack_width_mm": 26.0, "pack_height_mm": 120.0,
            "is_refill_system": False, "annual_sales_units": 185000,
            "components": [
                {"name": "Needle-nose Tube", "role": "Primary", "material": "Virgin HDPE", "sub": "HDPE ophthalmic precision tube", "weight_g": 6.5, "erp_weight_g": 6.5, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-ALP-02", "desig": "Compatible", "disruptor": False, "pump": None, "source": "AlphaPlast Spec"},
                {"name": "Ceramic Applicator Tip", "role": "Primary", "material": "Multi-material / Other", "sub": "Cooling ceramic tip + PP housing", "weight_g": 3.8, "erp_weight_g": 3.8, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-ALP-02", "desig": "Limited", "disruptor": False, "pump": None, "source": "AlphaPlast Spec"}
            ]
        },
        {
            "sku": "SKU-BC-304", "name": "Organic Cedarwood Deodorant Roll-On 50ml", "category": "Bodycare",
            "fill_volume_ml": 50.0, "net_weight_g": 52.0,
            "product_length_mm": 42.0, "product_width_mm": 42.0, "product_height_mm": 105.0,
            "pack_length_mm": 46.0, "pack_width_mm": 46.0, "pack_height_mm": 110.0,
            "is_refill_system": True, "annual_sales_units": 340000,
            "components": [
                {"name": "Roll-on Bottle", "role": "Primary", "material": "Virgin PP", "sub": "Refillable PP cylinder bottle", "weight_g": 16.0, "erp_weight_g": 16.0, "pcr_decl": 30.0, "pcr_evid": 30.0, "supp": "SUP-ECO-01", "desig": "Compatible", "disruptor": False, "pump": None, "source": "EcoPack Roll Spec"},
                {"name": "PP Roll-On Ball & Fitment", "role": "Primary", "material": "Virgin PP", "sub": "Hollow PP sphere + cage fitment", "weight_g": 5.5, "erp_weight_g": 5.5, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-EUR-08", "desig": "Compatible", "disruptor": False, "pump": None, "source": "EuroCaps Spec"},
                {"name": "Screw Cap", "role": "Primary", "material": "Virgin PP", "sub": "PP Domed cap", "weight_g": 7.0, "erp_weight_g": 7.0, "pcr_decl": 0.0, "pcr_evid": 0.0, "supp": "SUP-EUR-08", "desig": "Compatible", "disruptor": False, "pump": None, "source": "EuroCaps Spec"}
            ]
        }
    ]

    for p_info in products_master:
        comps_data = p_info.pop("components")
        prod = Product(**p_info)
        db.add(prod)
        db.flush()

        for c_data in comps_data:
            supp_code = c_data.pop("supp")
            supplier_id = suppliers[supp_code].id if supp_code in suppliers else None
            
            comp = PackagingComponent(
                product_id=prod.id,
                supplier_id=supplier_id,
                component_name=c_data["name"],
                component_role=c_data["role"],
                material_type=c_data["material"],
                sub_material=c_data["sub"],
                weight_g=c_data["weight_g"],
                erp_declared_weight_g=c_data["erp_weight_g"],
                declared_pcr_percent=c_data["pcr_decl"],
                evidence_pcr_percent=c_data["pcr_evid"],
                recyclability_designation=c_data["desig"],
                contains_metal_or_disruptor=c_data["disruptor"],
                pump_type=c_data["pump"],
                source_reference=c_data["source"]
            )
            db.add(comp)
        db.flush()

    # 5. Execute Data Quality Engine to create findings & planted diagnostic cards
    analyze_data_quality(db)

    # 6. Compute Assessments for all products
    for prod in db.query(Product).all():
        comps = prod.components
        empty_res = calculate_empty_space_ratio(
            prod.product_length_mm, prod.product_width_mm, prod.product_height_mm,
            prod.pack_length_mm, prod.pack_width_mm, prod.pack_height_mm
        )
        empty_space_pct = empty_res["empty_space_pct"]
        
        comp_dicts = [
            {
                "id": c.id, "weight_g": c.weight_g, "material_type": c.material_type,
                "evidence_pcr_percent": c.evidence_pcr_percent,
                "recyclability_designation": c.recyclability_designation,
                "contains_metal_or_disruptor": c.contains_metal_or_disruptor
            }
            for c in comps
        ]
        
        circ_res = calculate_circularity_score(comp_dicts, empty_space_pct, prod.is_refill_system)
        
        total_weight_g = sum(c.weight_g for c in comps)
        weighted_decl_pcr = sum(c.weight_g * (c.declared_pcr_percent / 100.0) for c in comps)
        weighted_evid_pcr = sum(c.weight_g * (c.evidence_pcr_percent / 100.0) for c in comps)
        decl_pcr_pct = round((weighted_decl_pcr / max(total_weight_g, 0.001)) * 100.0, 1)
        evid_pcr_pct = round((weighted_evid_pcr / max(total_weight_g, 0.001)) * 100.0, 1)
        
        carbon_footprint_gco2 = round(sum(
            calculate_component_carbon(c.weight_g, c.material_type, c.evidence_pcr_percent) * 1000.0
            for c in comps
        ), 1)
        annual_carbon_tonnes = round((carbon_footprint_gco2 * prod.annual_sales_units) / 1_000_000.0, 2)
        
        # Determine compliance status
        crit_findings = [f for f in prod.findings if f.severity in ["Critical", "High"] and f.verification_status == "Pending"]
        if len(crit_findings) >= 2:
            comp_status = "Non-Compliant"
        elif len(crit_findings) == 1:
            comp_status = "At Risk"
        else:
            comp_status = "Compliant"

        assessment = ProductAssessment(
            product_id=prod.id,
            assessment_date=datetime.utcnow(),
            completeness_pct=88.5 if len(prod.findings) == 0 else 72.0,
            circularity_score=circ_res["circularity_score"],
            indicative_recyclass_grade=circ_res["indicative_grade"],
            declared_pcr_pct=decl_pcr_pct,
            verified_pcr_pct=evid_pcr_pct,
            empty_space_ratio_pct=empty_space_pct,
            carbon_footprint_gco2=carbon_footprint_gco2,
            annual_carbon_tonnes=annual_carbon_tonnes,
            potential_savings_eur=round(prod.annual_sales_units * 0.038, 2),
            compliance_status=comp_status,
            summary_json={
                "breakdown": circ_res["breakdown"],
                "empty_space": empty_res
            }
        )
        db.add(assessment)
    db.flush()

    # 7. Create Compliance Roadmap 2026-2030 Actions
    roadmap_actions_data = [
        # 2026: Data foundation & baseline
        {
            "target_year": 2026, "priority": "P1-Urgent", "product_id": 1,
            "title": "ERP Weight Master Harmonization (Shampoo 250ml)",
            "description": "Align SAP material master bottle weight (26.0g) with verified supplier specification (28.5g) to eliminate €12,500 EPR audit exposure.",
            "responsible_owner": "Elena Rostova (Packaging Lead)", "target_date": "2026-Q3",
            "estimated_cost_eur": 2500.0, "expected_impact": "100% data fidelity, eliminates reporting penalty risk",
            "dependencies": "QA weigh-scale certificate", "status": "In Progress"
        },
        {
            "target_year": 2026, "priority": "P1-Urgent", "product_id": 3,
            "title": "Serum Folding Carton Right-Sizing (<40% Empty Space)",
            "description": "Redesign outer carton from 65x65x145mm to 36x36x102mm. Reduces empty space ratio from 74.5% to 19.8%, achieving PPWR Art 9 compliance.",
            "responsible_owner": "Sophie Chen (Sustainability DS)", "target_date": "2026-Q4",
            "estimated_cost_eur": 8500.0, "expected_impact": "-54% paperboard weight, €34,000/yr logistics savings",
            "dependencies": "GreenFiber Box tooling qualification", "status": "In Progress"
        },
        # 2027: Supplier evidence & documentation
        {
            "target_year": 2027, "priority": "P2-High", "product_id": 2,
            "title": "ISCC PLUS Chain-of-Custody Audit for Conditioner Tube",
            "description": "Audit AlphaPlast AG to verify 50% post-consumer resin claim on SKU-HC-102. Close gap between 15% certified and 50% claimed.",
            "responsible_owner": "Marcus Vance (Compliance Officer)", "target_date": "2027-Q2",
            "estimated_cost_eur": 12000.0, "expected_impact": "Full compliance with Green Claims Directive & PPWR Art 7",
            "dependencies": "Supplier contract amendment", "status": "Not Started"
        },
        {
            "target_year": 2027, "priority": "P2-High", "product_id": 4,
            "title": "Supplier Audit Renewal for AlphaPlast AG",
            "description": "Require re-certification of expired ISCC PLUS mass balance certificate (expired 2026-03-15).",
            "responsible_owner": "Marcus Vance (Compliance Officer)", "target_date": "2027-Q1",
            "estimated_cost_eur": 4000.0, "expected_impact": "Resolves supplier risk flag across 4 SKUs",
            "dependencies": "AlphaPlast management sign-off", "status": "In Progress"
        },
        # 2028: Material optimization & recyclability
        {
            "target_year": 2028, "priority": "P1-Urgent", "product_id": 1,
            "title": "Mono-Material All-Polyolefin Pump Conversion (Shampoo)",
            "description": "Replace PP + stainless spring pump with 100% all-polyolefin spring pump (Aptar/Silgan compatible). Elevates RecyClass from Class D to Class A.",
            "responsible_owner": "Elena Rostova (Packaging Lead)", "target_date": "2028-Q2",
            "estimated_cost_eur": 45000.0, "expected_impact": "+24 pts Circularity, 100% NIR sorting compliance",
            "dependencies": "Mold injection tooling and drop-testing", "status": "Not Started"
        },
        {
            "target_year": 2028, "priority": "P2-High", "product_id": 9,
            "title": "Carbon-Black Elimination in Dark Green PET Bottle",
            "description": "Reformulate green colorant with NIR-detectable masterbatch or switch to clear rPET with printed sleeve.",
            "responsible_owner": "Elena Rostova (Packaging Lead)", "target_date": "2028-Q3",
            "estimated_cost_eur": 18000.0, "expected_impact": "Eliminates recycling disruptor; transforms from Class E to Class B",
            "dependencies": "UV stability testing for micellar formula", "status": "Not Started"
        },
        # 2029: Recycled content & reuse/refill
        {
            "target_year": 2029, "priority": "P2-High", "product_id": 5,
            "title": "Scale Body Wash Refill Pouch & Standardize Dispenser",
            "description": "Introduce 1-litre mono-PE refill pouch with 75% material reduction; design permanent durable aluminium dispensing bottle.",
            "responsible_owner": "Sophie Chen (Sustainability DS)", "target_date": "2029-Q2",
            "estimated_cost_eur": 60000.0, "expected_impact": "-62% lifecycle CO2e per 1000 doses, PPWR Art 26 compliant",
            "dependencies": "Consumer refill pilot trial", "status": "Not Started"
        },
        # 2030: Portfolio optimization & ongoing monitoring
        {
            "target_year": 2030, "priority": "P3-Medium", "product_id": 7,
            "title": "Mono-Material Polyolefin Barrier Tube for Sunscreen",
            "description": "Phase out ABL aluminum laminate tube; deploy EVOH-barrier mono-HDPE recyclable tube.",
            "responsible_owner": "Elena Rostova (Packaging Lead)", "target_date": "2030-Q1",
            "estimated_cost_eur": 35000.0, "expected_impact": "RecyClass Class B qualification across suncare line",
            "dependencies": "Oxygen transmission rate (OTR) 12-month test", "status": "Not Started"
        }
    ]

    for a_data in roadmap_actions_data:
        action = RoadmapAction(**a_data)
        db.add(action)
    db.flush()

    # 8. Create Initial Audit Logs
    audit1 = AuditLog(
        actor_id="usr_01",
        actor_name="Elena Rostova (Packaging Lead)",
        action_type="SYSTEM_INITIALIZATION",
        entity_type="Database",
        entity_id=1,
        field_name="System Seed",
        old_value="Empty Database",
        new_value="20 Products, 8 Suppliers, Baseline Assessed",
        reason="Initial setup and baseline packaging digital twin configuration.",
        evidence_reference="PACKIQ Master Seed Script v1.0"
    )
    db.add(audit1)
    db.commit()
    print("Database successfully seeded with 20 products, 8 suppliers, and realistic test data.")

