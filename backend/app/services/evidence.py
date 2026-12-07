"""
PACKIQ AI - Evidence helpers
Certificate validity is judged from the real expiry date, not from a stored status label,
so a certificate silently passing its expiry date is detected automatically.
"""
from datetime import date, datetime
from typing import Optional, Dict, Any, List

EXPIRY_WARNING_DAYS = 90


def _parse_date(value: Optional[str]) -> Optional[date]:
    if not value:
        return None
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%Y/%m/%d", "%d.%m.%Y"):
        try:
            return datetime.strptime(str(value).strip()[:10], fmt).date()
        except ValueError:
            continue
    return None


def certificate_state(cert, today: Optional[date] = None) -> Dict[str, Any]:
    """
    Returns {"state": Active|Expiring|Expired|Revoked|Unverified, "days_left": int|None}.
    Explicit negative labels (Revoked/Missing/Unverified) always win over dates.
    """
    today = today or date.today()
    label = (cert.status or "").strip()
    if label in ("Revoked", "Missing", "Unverified", "Rejected"):
        return {"state": "Unverified" if label != "Revoked" else "Revoked", "days_left": None}

    expiry = _parse_date(cert.expiry_date)
    if expiry is None:
        # No date on file: trust the label but flag it as unverifiable
        return {"state": "Active" if label == "Active" else "Unverified", "days_left": None}

    days_left = (expiry - today).days
    if days_left < 0:
        state = "Expired"
    elif days_left <= EXPIRY_WARNING_DAYS:
        state = "Expiring"
    else:
        state = "Active"
    return {"state": state, "days_left": days_left}


def is_cert_valid(cert, today: Optional[date] = None) -> bool:
    return certificate_state(cert, today)["state"] in ("Active", "Expiring")


def supplier_cert_summary(supplier, today: Optional[date] = None) -> Dict[str, Any]:
    certs = list(supplier.certificates or []) if supplier else []
    states = [(c, certificate_state(c, today)) for c in certs]
    return {
        "total": len(certs),
        "valid": [c for c, s in states if s["state"] in ("Active", "Expiring")],
        "expiring": [(c, s["days_left"]) for c, s in states if s["state"] == "Expiring"],
        "expired": [c for c, s in states if s["state"] == "Expired"],
        "unverified": [c for c, s in states if s["state"] in ("Unverified", "Revoked")],
    }


def sync_certificate_statuses(db) -> int:
    """Writes the date-derived state back to Certificate.status. Returns number of changed rows."""
    from ..models import Certificate
    changed = 0
    for cert in db.query(Certificate).all():
        st = certificate_state(cert)["state"]
        new_label = {"Active": "Active", "Expiring": "Active", "Expired": "Expired"}.get(st)
        if new_label and cert.status != new_label:
            cert.status = new_label
            changed += 1
    if changed:
        db.flush()
    return changed
