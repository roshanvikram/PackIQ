"""
PACKIQ Vision AI — Product Recognition & Packaging Intelligence Engine
Multimodal product identification, component-level Bill of Materials generation,
resin identification code recognition, recyclability stream compatibility audit,
packaging carbon estimation, and engineering recommendations.
"""

import os
import re
import json
import math
import struct
import base64
from datetime import datetime
from typing import Dict, Any, List, Optional
from sqlalchemy.orm import Session

from ..models import Product, PackagingComponent, Supplier, Certificate, AuditLog
from .calculator import (
    calculate_component_carbon, calculate_empty_space_ratio,
    calculate_circularity_score, EMISSION_FACTORS, MATERIAL_COSTS
)
from .ppwr_rules import assess_product_ppwr

# ----------------- KNOWLEDGEBASE & BENCHMARK MATERIAL SPECS -----------------

PRESET_PRODUCTS = [
    {
        "id": "preset-shampoo-250",
        "name": "Hydra Boost Gentle Cleansing Shampoo 250ml",
        "brand": "L'Aura Essentials",
        "category": "Hair Care",
        "fill_volume_ml": 250,
        "net_weight_g": 260.0,
        "barcode": "3600523456789",
        "dimensions": {"prod_l": 55, "prod_w": 55, "prod_h": 175, "pack_l": 62, "pack_w": 62, "pack_h": 185},
        "components": [
            {
                "name": "Bottle Container",
                "role": "Primary Container",
                "predicted_material": "PET (Polyethylene Terephthalate)",
                "resin_code": "1 - PET",
                "alternative_materials": ["rPET (100% PCR)", "HDPE", "Bio-PE"],
                "estimated_weight_g": 26.5,
                "declared_pcr_pct": 25.0,
                "verified_pcr_pct": 0.0,
                "confidence": 0.94,
                "visual_evidence": "Clear cylindrical container with high optical clarity, injection blow molding base gate, and transparent shoulder contour.",
                "verification_needed": "Verify base embossing for RIC 1 triangle and supplier certificate for food-grade PCR content.",
                "recyclability_designation": "Compatible",
                "theoretically_recyclable": True,
                "design_compatible": True,
                "accepted_in_collection": True,
                "actually_recycled": True,
                "contains_disruptor": False,
                "disruptor_reason": None,
                "provenance": "AI inferred",
            },
            {
                "name": "Dispensing Lotion Pump",
                "role": "Dispenser",
                "predicted_material": "Mixed Polyolefin + 316 Stainless Steel Spring",
                "resin_code": "7 - OTHER (Mixed)",
                "alternative_materials": ["Mono-Material All-PP Pump", "Mono-PE Pump"],
                "estimated_weight_g": 12.0,
                "declared_pcr_pct": 0.0,
                "verified_pcr_pct": 0.0,
                "confidence": 0.89,
                "visual_evidence": "Actuator with dip tube and internal metal coil spring visible in dispensing chamber mechanism.",
                "verification_needed": "Confirm pump spring metallurgy (stainless steel disruptor) and feasibility of mono-material polyolefin switch.",
                "recyclability_designation": "Non-Recyclable",
                "theoretically_recyclable": False,
                "design_compatible": False,
                "accepted_in_collection": True,
                "actually_recycled": False,
                "contains_disruptor": True,
                "disruptor_reason": "Internal 316 stainless steel spring causes magnetic and eddy-current sorting errors and damages recycling shredder blades.",
                "provenance": "Visually detected",
            },
            {
                "name": "Pressure-Sensitive Label",
                "role": "Label",
                "predicted_material": "BOPP (Biaxially Oriented Polypropylene)",
                "resin_code": "5 - PP",
                "alternative_materials": ["Wash-off Adhesive PET Label", "Direct Silk Screen"],
                "estimated_weight_g": 1.2,
                "declared_pcr_pct": 0.0,
                "verified_pcr_pct": 0.0,
                "confidence": 0.82,
                "visual_evidence": "Full wrap adhesive film label covering 65% of bottle circumference; clear film border with acrylic adhesive.",
                "verification_needed": "Test alkali wash-off temperature (<65°C) to ensure label separates cleanly in float-sink PET wash baths.",
                "recyclability_designation": "Limited",
                "theoretically_recyclable": True,
                "design_compatible": False,
                "accepted_in_collection": True,
                "actually_recycled": False,
                "contains_disruptor": True,
                "disruptor_reason": "Non-washable acrylic adhesive leaves glue residue that discolors rPET flakes and produces black specks during extrusion.",
                "provenance": "AI inferred",
            }
        ]
    },
    {
        "id": "preset-nightcream-50",
        "name": "L'Aura Velvet Radiance Night Cream 50ml",
        "brand": "L'Aura Paris",
        "category": "Skin Care",
        "fill_volume_ml": 50,
        "net_weight_g": 48.0,
        "barcode": "3600529876543",
        "dimensions": {"prod_l": 62, "prod_w": 62, "prod_h": 50, "pack_l": 82, "pack_w": 82, "pack_h": 90},
        "components": [
            {
                "name": "Double-Wall Cream Jar",
                "role": "Primary Container",
                "predicted_material": "Flint Glass Container (Soda-Lime)",
                "resin_code": "70 - GL",
                "alternative_materials": ["Lightweighted Glass", "Mono-PP Refillable Jar", "rPET Jar"],
                "estimated_weight_g": 115.0,
                "declared_pcr_pct": 30.0,
                "verified_pcr_pct": 0.0,
                "confidence": 0.96,
                "visual_evidence": "Heavy thick-bottom glass base with molded seam line and high refraction index.",
                "verification_needed": "Confirm furnace cullet percentage from glassmaker technical specification.",
                "recyclability_designation": "Compatible",
                "theoretically_recyclable": True,
                "design_compatible": True,
                "accepted_in_collection": True,
                "actually_recycled": True,
                "contains_disruptor": False,
                "disruptor_reason": None,
                "provenance": "Visually detected",
            },
            {
                "name": "Metallic Screw Closure",
                "role": "Closure",
                "predicted_material": "Metalized ABS / Polypropylene Overcap",
                "resin_code": "7 - OTHER",
                "alternative_materials": ["Mono-PP Screw Cap with matte texture", "Aluminum Overcap"],
                "estimated_weight_g": 16.5,
                "declared_pcr_pct": 0.0,
                "verified_pcr_pct": 0.0,
                "confidence": 0.88,
                "visual_evidence": "Electroplated shiny gold finish over molded thermoplastic structure with foam sealing liner.",
                "verification_needed": "Check vacuum metallization thickness and verify presence of halogenated lacquers.",
                "recyclability_designation": "Non-Recyclable",
                "theoretically_recyclable": False,
                "design_compatible": False,
                "accepted_in_collection": False,
                "actually_recycled": False,
                "contains_disruptor": True,
                "disruptor_reason": "Metalized vacuum vapor coating prevents optical NIR recognition in material sorting facilities.",
                "provenance": "Visually detected",
            },
            {
                "name": "Secondary Folding Carton",
                "role": "Secondary Packaging",
                "predicted_material": "Virgin Bleached Paperboard (SBS)",
                "resin_code": "21 - PAP",
                "alternative_materials": ["FSC-Certified 100% Recycled Kraft Board"],
                "estimated_weight_g": 24.0,
                "declared_pcr_pct": 0.0,
                "verified_pcr_pct": 0.0,
                "confidence": 0.91,
                "visual_evidence": "Gloss laminated exterior box with gold foil stamping and oversized internal cardboard spacing frame.",
                "verification_needed": "Check plastic film lamination thickness (<5% w/w) for repulpability standard EN 13430.",
                "recyclability_designation": "Limited",
                "theoretically_recyclable": True,
                "design_compatible": False,
                "accepted_in_collection": True,
                "actually_recycled": True,
                "contains_disruptor": False,
                "disruptor_reason": None,
                "provenance": "Visually detected",
            }
        ]
    },
    {
        "id": "preset-serum-30",
        "name": "Botanical Radiance Vitamin C Serum 30ml",
        "brand": "Pure Organics",
        "category": "Skin Care",
        "fill_volume_ml": 30,
        "net_weight_g": 32.0,
        "barcode": "3600527654321",
        "dimensions": {"prod_l": 32, "prod_w": 32, "prod_h": 95, "pack_l": 40, "pack_w": 40, "pack_h": 110},
        "components": [
            {
                "name": "Amber Dropper Bottle",
                "role": "Primary Container",
                "predicted_material": "Amber Soda-Lime Glass",
                "resin_code": "72 - GL",
                "alternative_materials": ["Lightweight Amber Glass", "rPET Amber Bottle"],
                "estimated_weight_g": 42.0,
                "declared_pcr_pct": 40.0,
                "verified_pcr_pct": 35.0,
                "confidence": 0.95,
                "visual_evidence": "Amber tint glass bottle protecting light-sensitive active ingredients, standard DIN 18 thread.",
                "verification_needed": "Verify recycled cullet content documentation from glass plant.",
                "recyclability_designation": "Compatible",
                "theoretically_recyclable": True,
                "design_compatible": True,
                "accepted_in_collection": True,
                "actually_recycled": True,
                "contains_disruptor": False,
                "disruptor_reason": None,
                "provenance": "Visually detected",
            },
            {
                "name": "Pipette Dispenser Assembly",
                "role": "Dispenser",
                "predicted_material": "Multi-material (Glass tube + NBR rubber bulb + Aluminum collar)",
                "resin_code": "7 - OTHER",
                "alternative_materials": ["All-Polyolefin Dropper with TPE bulb"],
                "estimated_weight_g": 9.5,
                "declared_pcr_pct": 0.0,
                "verified_pcr_pct": 0.0,
                "confidence": 0.85,
                "visual_evidence": "Black elastomeric teat bulb affixed to aluminum ferrule with borosilicate glass pipette tip.",
                "verification_needed": "Determine whether consumer can easily separate rubber bulb from glass pipette.",
                "recyclability_designation": "Non-Recyclable",
                "theoretically_recyclable": False,
                "design_compatible": False,
                "accepted_in_collection": False,
                "actually_recycled": False,
                "contains_disruptor": True,
                "disruptor_reason": "Non-separable rubber bulb bonded to metal ring contaminates cullet glass and plastics recycling streams.",
                "provenance": "Visually detected",
            }
        ]
    }
]

# Material property lookup for synthetic component creation
CATEGORY_BENCHMARKS = {
    "Hair Care": {
        "container_material": "PET (Polyethylene Terephthalate)",
        "container_weight_ratio": 0.10, # weight_g ≈ volume_ml * 0.10
        "closure_material": "PP (Polypropylene)",
        "closure_weight": 5.5,
        "pump_material": "Mixed Polyolefin + 316 Stainless Steel Spring",
        "pump_weight": 11.5,
        "carton_ratio": 0.40,
    },
    "Skin Care": {
        "container_material": "Flint Glass Container (Soda-Lime)",
        "container_weight_ratio": 1.8,
        "closure_material": "PP (Polypropylene)",
        "closure_weight": 12.0,
        "pump_material": "Mixed Polyolefin + 316 Stainless Steel Spring",
        "pump_weight": 9.0,
        "carton_ratio": 0.50,
    },
    "Body Care": {
        "container_material": "HDPE (High-Density Polyethylene)",
        "container_weight_ratio": 0.09,
        "closure_material": "PP Flip-Top Closure",
        "closure_weight": 7.0,
        "pump_material": "Mixed Polyolefin + 316 Stainless Steel Spring",
        "pump_weight": 12.0,
        "carton_ratio": 0.10,
    },
    "Fragrance": {
        "container_material": "Extra-Flint Glass Bottle",
        "container_weight_ratio": 2.8,
        "closure_material": "Surlyn / Aluminum Overcap",
        "closure_weight": 22.0,
        "pump_material": "Crimp-on Aluminum Fine Mist Atomizer with Metal Spring",
        "pump_weight": 4.5,
        "carton_ratio": 0.60,
    },
    "Default": {
        "container_material": "PET (Polyethylene Terephthalate)",
        "container_weight_ratio": 0.11,
        "closure_material": "PP (Polypropylene)",
        "closure_weight": 6.0,
        "pump_material": "Mixed Polyolefin + 316 Stainless Steel Spring",
        "pump_weight": 10.0,
        "carton_ratio": 0.35,
    }
}

# ----------------- IMAGE ANALYSIS HELPER FUNCTIONS -----------------

def parse_image_dimensions_from_bytes(data: bytes) -> Dict[str, Any]:
    """
    Safely inspects binary header of PNG, JPEG, or WEBP without external dependencies.
    Extracts width, height, mime-type, and file size.
    """
    size_bytes = len(data)
    info = {"width": 800, "height": 800, "format": "UNKNOWN", "size_bytes": size_bytes}
    
    if size_bytes < 16:
        return info

    # PNG Header: \x89PNG\r\n\x1a\n
    if data.startswith(b'\x89PNG\r\n\x1a\n') and size_bytes >= 24:
        try:
            w, h = struct.unpack('>II', data[16:24])
            info.update({"width": int(w), "height": int(h), "format": "PNG"})
            return info
        except Exception:
            pass

    # JPEG Header: \xff\xd8
    if data.startswith(b'\xff\xd8'):
        info["format"] = "JPEG"
        try:
            idx = 2
            while idx < size_bytes - 9:
                marker, length = struct.unpack('>2sH', data[idx:idx+4])
                idx += 2
                if marker in [b'\xff\xc0', b'\xff\xc2']: # SOF0, SOF2
                    _, h, w = struct.unpack('>BHH', data[idx+2:idx+7])
                    info.update({"width": int(w), "height": int(h)})
                    return info
                idx += length
        except Exception:
            pass

    # WEBP Header: RIFF....WEBP
    if data.startswith(b'RIFF') and data[8:12] == b'WEBP':
        info["format"] = "WEBP"
        try:
            # VP8 format
            if data[12:16] == b'VP8 ' and size_bytes >= 30:
                w, h = struct.unpack('<HH', data[26:30])
                info.update({"width": int(w & 0x3fff), "height": int(h & 0x3fff)})
                return info
            # VP8L lossless
            elif data[12:16] == b'VP8L' and size_bytes >= 25:
                b0, b1, b2, b3 = struct.unpack('4B', data[21:25])
                w = 1 + (((b1 & 0x3f) << 8) | b0)
                h = 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6))
                info.update({"width": int(w), "height": int(h)})
                return info
        except Exception:
            pass

    return info


# ----------------- MAIN VISION AI ANALYSIS PIPELINE -----------------
# The pipeline lives in vision_pipeline.py; these wrappers keep the public API stable.

def analyze_vision_packaging(db: Session, images: List[Dict[str, Any]] = None, product_name: Optional[str] = None,
                             brand: Optional[str] = None, variant: Optional[str] = None, barcode: Optional[str] = None,
                             fill_volume_ml: Optional[float] = None, category: Optional[str] = None,
                             manual_specs: Optional[Dict[str, Any]] = None,
                             actor_name: str = "Elena Rostova (Packaging Lead)") -> Dict[str, Any]:
    from .vision_pipeline import run_vision_pipeline
    return run_vision_pipeline(db, images, product_name, brand, variant, barcode, fill_volume_ml, category,
                               manual_specs, actor_name, PRESET_PRODUCTS, CATEGORY_BENCHMARKS,
                               parse_image_dimensions_from_bytes)


def simulate_vision_changes(payload: Dict[str, Any]) -> Dict[str, Any]:
    from .vision_pipeline import simulate_vision
    return simulate_vision(payload)
