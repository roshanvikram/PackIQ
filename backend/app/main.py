"""
PACKIQ AI - Main FastAPI Application
"""
import os
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from .database import engine, Base, SessionLocal
from . import models
from .api.endpoints import router as api_router
from .services.seed_data import seed_database
from .services.assessment_engine import refresh_everything
from .services.auth import ensure_auth_columns, read_token, bearer

# Create tables (and add auth columns to databases created before auth existed)
Base.metadata.create_all(bind=engine)
ensure_auth_columns(engine)

# Seed database on startup if empty, then recompute every assessment from live data
db = SessionLocal()
try:
    seed_database(db)
    refresh_everything(db)
finally:
    db.close()

app = FastAPI(
    title="PACKIQ AI — Packaging Compliance & Circularity Intelligence Platform",
    description="Enterprise SaaS API for PPWR Readiness, Circularity Scoring, Recyclability Optimization, and Packaging Diagnostics.",
    version="1.0.0"
)

# CORS configuration for Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Every /api route needs a valid session token except these public ones
PUBLIC_API_PATHS = {
    "/api/auth/login", "/api/auth/signup", "/api/auth/demo", "/api/auth/demo-users", "/api/public/stats",
}


@app.middleware("http")
async def require_session(request: Request, call_next):
    path = request.url.path.rstrip("/") or "/"
    if request.method == "OPTIONS" or not path.startswith("/api") or path in PUBLIC_API_PATHS:
        return await call_next(request)
    user_id = read_token(bearer(request.headers.get("authorization")))
    if user_id is None:
        return JSONResponse({"detail": "Sign in required"}, status_code=401)
    request.state.user_id = user_id
    return await call_next(request)


app.include_router(api_router, prefix="/api")

@app.get("/")
def root():
    return {
        "platform": "PACKIQ AI",
        "status": "Online",
        "version": "1.0.0",
        "api_docs": "/docs"
    }

if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", 8001))
    uvicorn.run("app.main:app", host="127.0.0.1", port=port, reload=True)

