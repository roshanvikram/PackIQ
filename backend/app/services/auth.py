"""
PACKIQ AI - Authentication
  * Passwords: PBKDF2-HMAC-SHA256, 260k iterations, per-user random salt (stdlib only).
  * Sessions: HMAC-SHA256 signed tokens "v1.<user_id>.<expiry>.<signature>", 12 h lifetime.
  * Secret: PACKIQ_SECRET env var, else a random secret generated once and stored in backend/.packiq_secret.
  * Demo personas can sign in without a password while PACKIQ_ALLOW_DEMO is not "0".
"""
import base64
import hashlib
import hmac
import os
import re
import secrets
import time
from typing import Optional

from sqlalchemy import text
from sqlalchemy.orm import Session

from ..models import User

TOKEN_TTL_SECONDS = 12 * 3600
PBKDF2_ITERATIONS = 260_000
DEMO_EMAILS = {"elena.rostova@lauragroup.com", "marcus.vance@lauragroup.com", "sophie.chen@lauragroup.com"}
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

_SECRET_PATH = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), ".packiq_secret")


def _secret() -> bytes:
    env = os.getenv("PACKIQ_SECRET")
    if env:
        return env.encode()
    if not os.path.exists(_SECRET_PATH):
        with open(_SECRET_PATH, "w", encoding="utf-8") as fh:
            fh.write(secrets.token_hex(32))
    with open(_SECRET_PATH, encoding="utf-8") as fh:
        return fh.read().strip().encode()


def demo_enabled() -> bool:
    return os.getenv("PACKIQ_ALLOW_DEMO", "1") != "0"


# ---------------- passwords ----------------
def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, PBKDF2_ITERATIONS)
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_password(password: str, stored: Optional[str]) -> bool:
    if not stored:
        return False
    try:
        algo, iters, salt_b64, hash_b64 = stored.split("$")
        if algo != "pbkdf2_sha256":
            return False
        dk = hashlib.pbkdf2_hmac("sha256", password.encode(), base64.b64decode(salt_b64), int(iters))
        return hmac.compare_digest(dk, base64.b64decode(hash_b64))
    except (ValueError, TypeError):
        return False


def password_problem(password: str) -> Optional[str]:
    """Returns a human-readable reason the password is too weak, or None."""
    if len(password or "") < 8:
        return "Password must be at least 8 characters."
    if not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        return "Password must contain at least one letter and one number."
    return None


# ---------------- tokens ----------------
def _sign(payload: str) -> str:
    return base64.urlsafe_b64encode(hmac.new(_secret(), payload.encode(), hashlib.sha256).digest()).decode().rstrip("=")


def issue_token(user_id: int) -> dict:
    exp = int(time.time()) + TOKEN_TTL_SECONDS
    payload = f"v1.{user_id}.{exp}"
    return {"token": f"{payload}.{_sign(payload)}", "expires_at": exp}


def read_token(token: Optional[str]) -> Optional[int]:
    """Returns the user id for a valid, unexpired token, else None."""
    if not token:
        return None
    parts = token.split(".")
    if len(parts) != 4 or parts[0] != "v1":
        return None
    payload = ".".join(parts[:3])
    if not hmac.compare_digest(_sign(payload), parts[3]):
        return None
    try:
        user_id, exp = int(parts[1]), int(parts[2])
    except ValueError:
        return None
    if exp < time.time():
        return None
    return user_id


def bearer(header: Optional[str]) -> Optional[str]:
    if header and header.lower().startswith("bearer "):
        return header[7:].strip()
    return None


# ---------------- schema ----------------
def ensure_auth_columns(engine) -> None:
    """Adds users.password_hash / last_login_at to existing SQLite databases (no migration tool in this project)."""
    with engine.begin() as conn:
        cols = {row[1] for row in conn.execute(text("PRAGMA table_info(users)"))} if engine.url.get_backend_name() == "sqlite" else None
        if cols is None:
            return
        if "password_hash" not in cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN password_hash VARCHAR(255)"))
        if "last_login_at" not in cols:
            conn.execute(text("ALTER TABLE users ADD COLUMN last_login_at DATETIME"))


def user_by_email(db: Session, email: str) -> Optional[User]:
    return db.query(User).filter(User.email.ilike(email.strip())).first()
