@echo off
echo ======================================================================
echo PACKIQ AI - Packaging Compliance & Circularity Intelligence Platform
echo ======================================================================
echo Starting Backend (FastAPI on http://127.0.0.1:8001)...
start "PACKIQ AI - Backend" cmd /k "cd /d "%~dp0backend" && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload"

echo Starting Frontend (Next.js on http://localhost:3001)...
start "PACKIQ AI - Frontend" cmd /k "cd /d "%~dp0frontend" && npm run dev -- -p 3001"

echo.
echo Both services are starting!
echo Web Application: http://localhost:3001 (or http://localhost:3000)
echo Backend API Docs: http://127.0.0.1:8001/docs
echo ======================================================================
