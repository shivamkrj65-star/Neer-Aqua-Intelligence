# Neer -- Smart water management system

Neer tells a city water operator which zone will run short, why, and exactly how to share the available water today.

> **Note:** All city, reservoir, weather, and flow data shown in this app is **simulated** using a fixed seed (`seed = 42`, 180 days of hourly history).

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

Then open `http://localhost:5173`. API docs are at `http://localhost:8000/docs`.

## Architecture

```mermaid
flowchart LR
  UI["React + TypeScript + Vite (5173)"] -->|"HTTP /api"| API["FastAPI Backend (8000)"]
  API --> DB["SQLite (SQLModel)"]
  API --> SIM["Deterministic Simulator (180d, seed=42)"]
  API --> SVC["Cleaning · Forecast · Shortage MC · Leak · Allocation"]
```

## Formulas

- **Data cleaning:** negative flow and stuck sensors (≥ 6 identical consecutive hours) flagged `suspect`; missing gaps ≤ 3h linearly interpolated; longer gaps stay `missing`; zones with > 20% suspect readings today excluded from leak alerts.
- **Demand forecast:** 8-week same-weekday median baseline + Ridge regression on temperature/rain residuals, evaluated on a rolling-origin 30-day backtest with `p10–p90` residual bands. Falls back to baseline when Ridge does not beat it.
- **Shortage prediction:** 500-run Monte Carlo over 14 days (`next_level = clip(level + inflow - released - losses, 0, capacity)`). Shortage day when `usable < 3 × median_daily_demand`. `days_of_cover = usable / median_daily_demand` (ignores inflow; noted in tooltip).
- **Leak & burst detection:** Minimum Night Flow (01:00–05:00) over 28 clean nights; suspected leak when `MNF > median + 3 × max(MAD, 5% baseline)` for 3 consecutive nights; immediate burst when `flow ≥ 1.8× expected` and `pressure down ≥ 20%`.
- **Allocation engine:** `releasable = min(plant_capacity, (usable + expected_inflow) / planning_horizon_days)`. Priority 1 full demand → floors (`70 LPCD` default for residential/mixed, `60%` non-residential) → proportional sharing for P2, then P3 → R2→Z3 transfer valve (`4.0 ML/day` max). Flags `"Floor cannot be met"` with tanker suggestions (`10,000 L` each).

## Measured accuracy (180-day seeded dataset)

- **Leak & burst detection (vs. hidden `truth_fault` table):**
  - Precision: **100%** (`TP = 2, FP = 0`)
  - Recall: **100%** (`FN = 0`)
  - Mean hours to detect: **34.0 h** (slow leak caught on night 3; burst caught immediately)
- **Demand forecast (30-day rolling backtest MAPE):**

| Zone | Active method | Baseline MAPE | Ridge MAPE |
|---|---|---|---|
| Z1 · Civil Hospital | `weekday_median_plus_ridge` | 0.96% | **0.61%** |
| Z2 · Old Market | `weekday_median_plus_ridge` | 5.27% | **4.75%** |
| Z3 · Riverside Colony | `weekday_median_8w` | **1.44%** | 1.63% |
| Z4 · Hill Extension | `weekday_median_plus_ridge` | 1.04% | **0.71%** |
| Z5 · Tech Park | `weekday_median_8w` | **1.12%** | 1.52% |
| Z6 · Industrial Estate | `weekday_median_8w` | **0.88%** | 0.95% |

## 3-minute demo flow

1. **Resident** view — show today's supply times in plain English, then switch to **हिन्दी**.
2. **Overview** — point out the worst-issue banner, tall vertical **Staff Gauges** (R1/R2), and inline SVG network schematic.
3. Click **Z2 · Old Market** — inspect the 7d actual + forecast band chart and 28-night MNF chart, then click **Send technician**.
4. **Field** view — add a finding note and mark **Found leak** (offline queue ready).
5. **Scenarios** — trigger **Failed monsoon** to shift reservoir cover and shortage risk.
6. **Plan** — click **Generate draft plan**, expand **Z4 · Hill Extension** (`Why?`), toggle **Compare vs equal cut**, then **Approve plan** (double-click protected, stale-plan conflict protected, logged to audit).
7. **Log & report** — show the measured precision/recall/MAPE scores, filterable audit log, and **Export weekly CSV**.

## Assumptions & limits

- Simulated city with 6 zones and 2 reservoirs (fixed seed).
- Demo role views are **not** real authentication.
- Does not model full hydraulic pressure equations or pipe transients.
- Offline fonts use local system fallbacks so no CDN call is needed.

## Team roles

To be filled in by the hackathon team.
