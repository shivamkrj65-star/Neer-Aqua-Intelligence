# Neer — Smart water management system

Neer tells a city water operator which zone will run short, why, and exactly how to share the available water today.

> **Status:** Phase 0 (foundation & health check). All data shown in this app is **simulated**.

## Problem

- Operators often see consumption only after billing, weeks late.
- Leaks run unnoticed because no one compares night flow against normal.
- Shortages are handled by phone calls and guesswork.
- Cuts are applied unevenly, so tail-end areas suffer most.
- Citizens get no warning and cannot plan storage.

## One-command setup

On macOS / Linux / WSL / Git Bash:

```bash
make install
make demo
```

On Windows PowerShell:

```powershell
pip install -r backend/requirements.txt
cd frontend; npm install; cd ..
./scripts/demo.ps1
```

Then open `http://localhost:5173`. API health check is at `http://localhost:8000/api/health`.

## Architecture

```mermaid
flowchart LR
  UI["React + Vite Frontend (5173)"] -->|"HTTP /api"| API["FastAPI Backend (8000)"]
  API --> DB["SQLite (SQLModel)"]
  API --> SIM["Deterministic Simulator"]
  API --> SVC["Forecast, Shortage, Leak, Allocation"]
```

## Formulas (implemented in Phases 2–3)

- Forecast: 8-week weekday median + ridge regression on temperature/rain residuals.
- Shortage: 500-run Monte Carlo over 14 days; shortage when usable storage < 3 days median demand.
- Leak: MNF (01:00–05:00) > baseline median + 3 × MAD (5% floor) for 3 consecutive nights.
- Allocation: Priority 1 full demand → floors (`min_lpcd = 70` default) → proportional share for P2, then P3 → R2→Z3 valve (4 ML/day max).

## Measured accuracy

Pending Phase 2 backtest.

## Assumptions & limits

- Simulated city with 6 zones and 2 reservoirs (fixed seed).
- Demo role switcher is **not** real authentication.
- Does not model full pipe hydraulics.

## Team roles

To be filled in by the hackathon team.
