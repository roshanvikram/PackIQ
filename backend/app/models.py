from datetime import datetime
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, DateTime, ForeignKey, Text, JSON
)
from sqlalchemy.orm import relationship
from .database import Base

class Organization(Base):
    __tablename__ = "organizations"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    sector = Column(String(100), default="Consumer Goods")
    created_at = Column(DateTime, default=datetime.utcnow)

class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True, index=True)
    org_id = Column(Integer, ForeignKey("organizations.id"), nullable=True)
    name = Column(String(255), nullable=False)
    email = Column(String(255), unique=True, nullable=False)
    company_name = Column(String(255), default="L'Aura Group Intl.")
    role = Column(String(50), default="Packaging Engineer") # Packaging Engineer, Compliance Officer, Sustainability Lead, Procurement
    password_hash = Column(String(255), nullable=True)  # PBKDF2; NULL for demo personas / legacy accounts
    last_login_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

class Supplier(Base):
    __tablename__ = "suppliers"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    code = Column(String(50), unique=True, nullable=False)
    contact_name = Column(String(100))
    email = Column(String(100))
    country = Column(String(50), default="EU")
    risk_tier = Column(String(20), default="Low") # Low, Medium, High, Critical
    overall_score = Column(Float, default=85.0)
    verification_status = Column(String(30), default="Verified") # Verified, Pending, Action Required, Rejected
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    certificates = relationship("Certificate", back_populates="supplier", cascade="all, delete-orphan")
    components = relationship("PackagingComponent", back_populates="supplier")

class Certificate(Base):
    __tablename__ = "certificates"
    id = Column(Integer, primary_key=True, index=True)
    supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=False)
    cert_type = Column(String(50), nullable=False) # ISCC PLUS, RecyClass, FSC, GRS, ISO 14001, FDA CoC
    cert_number = Column(String(100), nullable=False)
    issuing_body = Column(String(100))
    issue_date = Column(String(20))
    expiry_date = Column(String(20))
    status = Column(String(30), default="Active") # Active, Expired, Missing, Unverified
    scope = Column(String(255))
    file_url = Column(String(255), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    supplier = relationship("Supplier", back_populates="certificates")

class Product(Base):
    __tablename__ = "products"
    id = Column(Integer, primary_key=True, index=True)
    sku = Column(String(100), unique=True, nullable=False)
    name = Column(String(255), nullable=False)
    brand = Column(String(100), default="Aura Care")
    category = Column(String(100), default="Personal Care") # Haircare, Skincare, Bodycare, Fragrance, Oral Care
    fill_volume_ml = Column(Float, default=250.0)
    net_weight_g = Column(Float, default=250.0)
    
    # Internal product dimensions (mm)
    product_length_mm = Column(Float, default=60.0)
    product_width_mm = Column(Float, default=60.0)
    product_height_mm = Column(Float, default=160.0)
    
    # Outer packaging dimensions (mm)
    pack_length_mm = Column(Float, default=70.0)
    pack_width_mm = Column(Float, default=70.0)
    pack_height_mm = Column(Float, default=180.0)
    
    is_refill_system = Column(Boolean, default=False)
    annual_sales_units = Column(Integer, default=150000)
    status = Column(String(50), default="Active")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    components = relationship("PackagingComponent", back_populates="product", cascade="all, delete-orphan")
    findings = relationship("DataQualityFinding", back_populates="product", cascade="all, delete-orphan")
    assessments = relationship("ProductAssessment", back_populates="product", cascade="all, delete-orphan")
    scenarios = relationship("EngineeringScenario", back_populates="product", cascade="all, delete-orphan")
    roadmap_actions = relationship("RoadmapAction", back_populates="product")

class PackagingComponent(Base):
    __tablename__ = "packaging_components"
    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    supplier_id = Column(Integer, ForeignKey("suppliers.id"), nullable=True)
    component_name = Column(String(100), nullable=False) # Bottle, Closure, Pump, Label, Secondary Carton
    component_role = Column(String(50), default="Primary") # Primary, Secondary, Tertiary
    material_type = Column(String(50), nullable=False) # rPET, PET, HDPE, PP, Glass, Paperboard, Aluminum, Multi-material
    sub_material = Column(String(100), nullable=True) # e.g. Virgin Clear PET, PP + Stainless Spring
    weight_g = Column(Float, nullable=False)
    erp_declared_weight_g = Column(Float, nullable=True)
    
    declared_pcr_percent = Column(Float, default=0.0) # Claimed
    evidence_pcr_percent = Column(Float, default=0.0) # Verified by CoC / certificate
    
    recyclability_designation = Column(String(50), default="Compatible") # Compatible, Limited, Incompatible
    contains_metal_or_disruptor = Column(Boolean, default=False)
    pump_type = Column(String(50), nullable=True) # All-Polyolefin, Standard Metal Spring, Foam Pump, Dispenser Cap
    color = Column(String(50), default="Clear / Transparent")
    barrier_coating = Column(String(100), default="None")
    is_separable = Column(Boolean, default=True)
    is_reusable = Column(Boolean, default=False)
    
    carbon_factor_kgco2_per_kg = Column(Float, default=2.15) # Emission factor
    unit_cost_eur = Column(Float, default=0.12)
    source_reference = Column(String(255), default="ERP BOM v3.2")
    created_at = Column(DateTime, default=datetime.utcnow)

    product = relationship("Product", back_populates="components")
    supplier = relationship("Supplier", back_populates="components")

class SourceDocument(Base):
    __tablename__ = "source_documents"
    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String(255), nullable=False)
    file_type = Column(String(50), nullable=False) # BOM_EXCEL, SUPPLIER_DEC, PURCHASING_CSV, SPEC_PDF
    upload_date = Column(DateTime, default=datetime.utcnow)
    uploaded_by = Column(String(100), default="System")
    record_count = Column(Integer, default=0)
    parse_status = Column(String(50), default="Success") # Success, Warning, Failed
    file_size_kb = Column(Float, default=45.0)
    provenance_metadata = Column(JSON, nullable=True)

class DataQualityFinding(Base):
    __tablename__ = "data_quality_findings"
    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    component_id = Column(Integer, ForeignKey("packaging_components.id"), nullable=True)
    finding_code = Column(String(50), nullable=False) # DQE-001, etc.
    title = Column(String(255), nullable=False)
    finding_type = Column(String(100), nullable=False) # Weight Mismatch, Material Conflict, Unverified PCR, Missing Certificate, Expired Certificate, Recycling Disruptor, Excessive Empty Space
    severity = Column(String(30), default="Medium") # Critical, High, Medium, Low
    
    erp_value = Column(String(255), nullable=True)
    supplier_value = Column(String(255), nullable=True)
    difference_val = Column(String(255), nullable=True)
    confidence_score = Column(Float, default=0.92) # 0.0 to 1.0
    
    root_cause = Column(Text, nullable=True)
    technical_implication = Column(Text, nullable=True)
    financial_exposure_est = Column(String(100), default="€5,000 - €15,000 / yr")
    recommendation = Column(Text, nullable=True)
    suggested_fix = Column(Text, nullable=True)
    
    # Human-in-the-loop Governance
    verification_status = Column(String(50), default="Pending") # Pending, Accepted, Corrected, Rejected, Escalated
    resolution_notes = Column(Text, nullable=True)
    reviewed_by = Column(String(100), nullable=True)
    reviewed_at = Column(DateTime, nullable=True)
    is_planted_error = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    product = relationship("Product", back_populates="findings")

class ProductAssessment(Base):
    __tablename__ = "product_assessments"
    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    assessment_date = Column(DateTime, default=datetime.utcnow)
    
    completeness_pct = Column(Float, default=85.0)
    circularity_score = Column(Float, default=68.5) # 0 to 100 MCI-inspired indicative score
    indicative_recyclass_grade = Column(String(10), default="B") # A, B, C, D, E, F (Indicative internal assessment)
    declared_pcr_pct = Column(Float, default=25.0)
    verified_pcr_pct = Column(Float, default=15.0)
    empty_space_ratio_pct = Column(Float, default=32.0)
    carbon_footprint_gco2 = Column(Float, default=120.0) # Grams CO2e per pack
    annual_carbon_tonnes = Column(Float, default=18.0)
    potential_savings_eur = Column(Float, default=12500.0)
    
    compliance_status = Column(String(50), default="At Risk") # Compliant, At Risk, Non-Compliant
    summary_json = Column(JSON, nullable=True)

    product = relationship("Product", back_populates="assessments")

class EngineeringScenario(Base):
    __tablename__ = "engineering_scenarios"
    id = Column(Integer, primary_key=True, index=True)
    product_id = Column(Integer, ForeignKey("products.id"), nullable=False)
    scenario_name = Column(String(255), nullable=False)
    created_by = Column(String(100), default="Packaging Engineer")
    baseline_params = Column(JSON, nullable=True)
    modified_params = Column(JSON, nullable=True)
    delta_circularity = Column(Float, default=0.0) # e.g. +14.2
    delta_carbon_pct = Column(Float, default=0.0) # e.g. -22.5%
    delta_weight_g = Column(Float, default=0.0) # e.g. -4.5g
    delta_cost_pct = Column(Float, default=0.0) # e.g. -3.1%
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    product = relationship("Product", back_populates="scenarios")

class RoadmapAction(Base):
    __tablename__ = "roadmap_actions"
    id = Column(Integer, primary_key=True, index=True)
    target_year = Column(Integer, nullable=False) # 2026, 2027, 2028, 2029, 2030
    priority = Column(String(20), default="P2-High") # P1-Urgent, P2-High, P3-Medium, P4-Low
    product_id = Column(Integer, ForeignKey("products.id"), nullable=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    responsible_owner = Column(String(100), default="Packaging Lead")
    target_date = Column(String(50), default="2026-Q4")
    estimated_cost_eur = Column(Float, default=15000.0)
    expected_impact = Column(String(255), default="+12% Circularity, -18% CO2e")
    dependencies = Column(String(255), default="Supplier tooling qualification")
    status = Column(String(50), default="In Progress") # Not Started, In Progress, Under Review, Completed
    updated_at = Column(DateTime, default=datetime.utcnow)

    product = relationship("Product", back_populates="roadmap_actions")

class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=datetime.utcnow)
    actor_id = Column(String(100), default="usr_eng_01")
    actor_name = Column(String(100), default="Elena Rostova (Packaging Lead)")
    action_type = Column(String(100), nullable=False) # DECISION_ACCEPTED, DECISION_CORRECTED, OVERRIDE_RECYCLED_CONTENT, SPEC_CHANGE, EVIDENCE_LINKED
    entity_type = Column(String(100), nullable=False) # Finding, Product, Component, Supplier, Scenario
    entity_id = Column(Integer, nullable=False)
    field_name = Column(String(100), nullable=True)
    old_value = Column(Text, nullable=True)
    new_value = Column(Text, nullable=True)
    reason = Column(Text, nullable=False)
    evidence_reference = Column(String(255), nullable=True)

