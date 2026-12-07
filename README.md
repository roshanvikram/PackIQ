# PACKIQ AI — Packaging Compliance & Circularity Intelligence Platform

**PACKIQ AI** is an enterprise packaging compliance and circularity intelligence platform built for consumer goods, personal care, and cosmetics manufacturers. It transforms fragmented spreadsheets, ERP master data, supplier technical specifications, and lab test reports into an explainable packaging digital twin.

> **Regulatory Notice:** *PACKIQ AI assessments, indicative RecyClass ratings, and PPWR readiness scores are explainable internal engineering diagnostic models for corporate planning and optimization. They do not constitute official legal advice or accredited regulatory certification.*

---

## Key Modules & Platform Features

1. **PACKIQ Vision AI — Product Recognition & Packaging Intelligence (Flagship)**:
   - **Multimodal Input Support**: Upload one or multiple packaging photographs (front, back, bottom, cap/closure, pump/dispenser, labels, secondary carton), live webcam capture, or text-based search (product title, brand name, barcode / GTIN, fill volume).
   - **Component-Level Bill of Materials (BOM)**: Automatically detects primary container, closure, dispensing mechanisms, labels, and secondary packaging with predicted materials, resin identification codes (RIC 1–7), alternative polymer candidates, and confidence ratings.
   - **Sorting Disruptor Audit**: Identifies 316 stainless steel springs in dispensing pumps, permanent acrylic adhesives, and vacuum metallized coatings that disrupt optical NIR sorting.
   - **4-Tier Recyclability Framework**: Transparently distinguishes *Theoretically Recyclable*, *Design-Compatible (D4R)*, *Accepted in Kerbside Collection*, and *Actually Recycled at Scale*.
   - **Packaging Carbon Engine**: Calculates component-level GHG emissions across Virgin Baseline, Current PCR blend, and Proposed Eco-Design scenarios with uncertainty ranges.
   - **Interactive What-If Simulator**: Real-time interactive substitution of materials, weights, PCR %, and packaging dimensions with immediate recalculation of Circularity Score, Recyclability Grade, and costs.
   - **AI Diagnostic Cards**: Detailed root-cause explanations with environmental implications, business/regulatory risks under EU PPWR, and recommended engineering solutions.
   - **Evidence & Verification Dossier**: Classifies all data provenance (`Visually detected`, `AI inferred`, `Document verified`, `Supplier declared`, `Human approved`, `Unknown`) and lists laboratory/regulatory testing gaps.
   - **Export / Print**: Audit-ready printable executive report with timestamp and legal disclaimers.

2. **Executive Intelligence Dashboard**:
   - 10 interactive calculated KPIs (Products assessed, completeness %, critical compliance gaps, supplier verification %, average circularity score, verified vs declared PCR %, annual packaging carbon footprint, potential packaging cost savings, detected conflicts, and pending human reviews).
   - Packaging material distribution by mass (PET, HDPE, PP, Glass, Aluminum, Paperboard).
   - PPWR compliance status pie distribution (Compliant, At Risk, Non-Compliant).
   - Supplier performance and risk ranking.
   - Priority engineering action recommendations.

2. **Multi-Source Data Ingestion**:
   - Guided ingestion center supporting CSV and Excel (`.xlsx`, `.xls`) uploads.
   - Automatic column structure identification and standardized packaging schema mapping.
   - Type validation, unit checks, and duplicate record detection.
   - Source-level provenance (retains source filename, row identifier, import timestamp, and owner).
   - Conflict detection: Conflicting weights or specifications are flagged for human review rather than silently overwritten.
   - Includes one-click **"Load Demo Supplier BOM CSV"** for instant demonstration.

3. **Packaging Digital Twin**:
   - Component-level BOM explorer (Primary container, closure, dispensing pump, wrap label, secondary folding box).
   - Displays component dimensions, weight, ERP master weight, declared and verified PCR percentages, recyclability designation, metal springs/disruptors, carbon factors, and supplier links.
   - Interactive Spec Editor: Allows editing weights, materials, or PCR percentages, with live recalculation and audit logging.

4. **AI Data Quality Engine & Ground-Truth Verification**:
   - Deterministic validation rules and AI classification detecting weight discrepancies, material conflicts, metal springs in pumps, unverified PCR claims, missing/expired supplier certificates, and excessive empty space (>40%).
   - Ground-Truth Benchmark verification showing 100% recall on planted defects and 100% precision with zero false positives.
   - Human-in-the-loop governance: Accept, Correct, Reject, or Escalate findings with mandatory justification reasons.

5. **PPWR Gap Assessment (EU 2025/2030)**:
   - Evaluates products against EU Packaging & Packaging Waste Regulation articles:
     - **Article 6**: Design for Recycling (D4R) & recyclability stream compatibility.
     - **Article 7**: Minimum post-consumer recycled plastic content (&ge;30% for PET, &ge;35% for other plastics by 2030).
     - **Article 9**: Packaging minimization & 40% empty space ratio ceiling.
     - **Article 11**: Harmonized material labelling and sorting pictograms.
     - **Article 12**: Restricted substances (PFAS and heavy metals &lt;100 ppm).
     - **Article 26**: Reuse and refill system requirements.
     - **Article 38**: Technical documentation and due diligence dossiers.

6. **Circularity Intelligence Engine**:
   - Explainable Material Circularity Index (MCI)-inspired internal score (0–100) based on transparent weighting: Recycled Content (30%), Design for Recycling Compatibility (40%), Material Efficiency (20%), and Refill Bonus (10%).
   - Indicative RecyClass-style ratings (Class A through Class F).
   - Identifies weakest components and prioritizes redesign candidates.

7. **Recyclability & Material Optimization**:
   - Evaluates sorting disruptors (such as 316 stainless steel springs in pumps, opaque carbon-black PET, and non-separable aluminum barrier foil laminates).
   - Proposes mono-material alternatives (e.g., all-polyolefin pumps compatible with Aptar/Silgan models, EVOH-barrier tubes).
   - Compares expected recyclability improvements, supplier tooling feasibility, and unit cost impact.

8. **Recycled Content (PCR) Readiness**:
   - Compares declared PCR claims against verified chain-of-custody documentation (ISCC PLUS, EuCertPlast).
   - Quantifies greenwashing exposure gap to protect against regulatory scrutiny under the EU Green Claims Directive.

9. **Packaging Minimization Engine**:
   - Mathematical formula: `Empty Space Ratio = ((Pack Volume - Product Volume) / Pack Volume) * 100`.
   - Identifies secondary cartons exceeding the 40% regulatory ceiling.
   - Right-sizing simulator calculating material weight reduction and logistics volume savings.

10. **Carbon Footprint Intelligence**:
    - Cradle-to-gate packaging material carbon emissions: `Sum(Material Weight * Emission Factor)`.
    - Differentiates virgin vs certified recycled plastic factors (e.g., Virgin PET 2.35 kg CO₂e/kg vs rPET 0.72 kg CO₂e/kg, a 69.4% reduction).
    - Modeled per unit and scaled across annual sales volume.

11. **Supplier Management & Traceability**:
    - Profiles 8 packaging component vendors with risk tiers, overall quality scores, and verification statuses.
    - Active and expired third-party certificate registry (ISCC PLUS, FSC, ISO 14001, EuCertPlast).
    - Status management actions with automated audit logging.

12. **Refill & Reuse Feasibility Engine**:
    - Simulates 10-cycle reuse architectures (e.g., durable container + concentrated refill pouch) vs single-use packaging.
    - Demonstrates ~66% material weight reduction, break-even at cycle 3, and -58% lifecycle carbon reduction.

13. **AI Explainable Diagnostic Cards**:
    - 14-dimension technical cards covering: Finding title, affected product & component, what is wrong, evidence from source records, why it matters, technical root cause, potential compliance implications, estimated financial exposure, recommended engineering fix, alternative material suggestions, expected score improvement, confidence level, and human verification status.

14. **What-If Engineering Simulator**:
    - Interactive simulation workspace allowing users to adjust packaging material, component light-weighting sliders (-40% to +20%), PCR blend percentage (0–100%), mono-material pump toggles, box empty space ratios, and refill architecture.
    - Computes live before-and-after comparisons across circularity score, carbon footprint, packaging weight, and unit cost.
    - Save scenario functionality for engineering design reviews.

15. **Compliance Roadmap 2026–2030**:
    - Phased trajectory:
      - **2026**: Data foundation, ERP weight harmonization, box minimization.
      - **2027**: Supplier evidence, ISCC PLUS renewals, green claims defense.
      - **2028**: Material optimization, all-polyolefin pump conversion.
      - **2029**: Scale PCR blends to &ge;30%, launch refill systems.
      - **2030**: Full portfolio compliance, zero Class D/E packaging on market.
    - Interactive task tracking with owners, budgets, target quarters, and creation modal.

16. **Audit & Governance Log**:
    - Immutable audit trail recording actor identity, timestamp, action type, entity type, before/after value transition, mandatory justification reason, and evidence references.

17. **AI Packaging Intelligence Assistant**:
    - Embedded slide-over assistant answering questions with grounded database retrieval, source citations, calculation explanations, and clear disclaimers.

18. **Branded Landing Page & Authentication Center**:
    - **Landing Page (`/landing`)**: Hero section, module highlights, PPWR 2025–2030 readiness metrics, workflow timeline, regulatory framework trust badges, and direct call-to-action buttons.
    - **Login (`/login`)**: Direct email authentication with password entry, plus 3 instant one-click demo personas:
      - **Elena Rostova** (Packaging Lead)
      - **Marcus Vance** (Compliance Officer)
      - **Sophie Chen** (Sustainability Data Scientist)
    - **Sign Up (`/signup`)**: Enterprise onboarding capturing Full Name, Work Email, Company Name, and Role selection.
    - **Route Guarding**: Automatic authentication check redirecting unauthenticated visitors to `/landing` while preserving active sessions via `AuthContext` and local storage.
    - **User Profile & Sign Out**: Dynamic company name badge, user initials avatar, role display, and instant sign-out control in the dashboard sidebar.

---

## Technical Architecture

- **Frontend**: Next.js 14, React 18, TypeScript, Tailwind CSS, Lucide React, Recharts.
- **Backend**: Python 3.12, FastAPI, SQLAlchemy, Pydantic, Pandas, OpenPyXL.
- **Database**: SQLite (local zero-config) with complete schema support for PostgreSQL via `DATABASE_URL`.
- **Design System**: Emerald Green (`#047857` / `#059669`), Slate/Navy typography (`#0f172a`), refined cards, soft backgrounds (`#f8fafc`).

---

## Quick Start Guide

### 1. Launch All Services (Windows)
Double-click `run_packiq.bat` or run:
```powershell
.\run_packiq.bat
```

### 2. Manual Startup

#### Backend
```powershell
cd backend
.venv\Scripts\activate
uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload
```
API Documentation: `http://127.0.0.1:8001/docs`

#### Frontend
```powershell
cd frontend
npm run dev
```
Web Application: `http://localhost:3000`

---

## Demonstration Data

The database comes pre-seeded with **20 personal care and cosmetics products** (Shampoos, Conditioners, Serums, Night Creams, Body Washes, Clay Masks, Sunscreens, Fragrances, Deodorants, Hair Masks), **8 realistic suppliers**, registered certificates, and intentionally planted test defects (weight discrepancies, metal pump springs, expired ISCC certs, unverified PCR claims, empty space >40%) to demonstrate diagnostic accuracy.

