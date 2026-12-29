# Architectural & Spec Decisions

This file records every choice made where `SPEC.md` is ambiguous or requires a local assumption.

## Phase 0

1. **Offline fonts:** `SPEC.md` §10.3 specifies Archivo, Source Sans 3, and Noto Sans Devanagari, and §21 requires the demo to work offline. We will install `@fontsource/archivo`, `@fontsource/source-sans-3`, and `@fontsource/noto-sans-devanagari` when offline bundling is needed, or use them via CSS with clean system-font fallbacks so no CDN call is required at runtime. In Phase 0 we declare the exact font stacks in `tokens.css` with local system fallbacks; we will bundle `@fontsource` packages in Phase 4/6 if npm registry access is available.
2. **Windows `make demo`:** `make` is not installed by default on Windows. We commit a standard `Makefile` (`make demo`) for macOS/Linux/WSL/Git Bash and a companion `scripts/demo.ps1` script for Windows PowerShell.
3. **Plant capacity defaults:** §8.5 references `plant capacity` in `releasable = min(plant capacity, (usable storage + expected inflow) / planning_horizon_days)`, though §6.2 omits it. Defaults to be configured in Phase 1: `R1 = 35.0 ML/day`, `R2 = 12.0 ML/day` (comfortable headroom over expected demand so storage drives constraints during shortages).
4. **Priority 1 vs releasable invariant:** If Priority 1 demand ever exceeds `releasable`, Priority 1 is capped at `releasable` and the plan flags `"Floor cannot be met"` with the deficit in ML.
5. **R2→Z3 valve accounting:** The valve transfers up to 4.0 ML/day from R2 to Z3. Per-source invariants track actual drawn volume (`sum(drawn_from_R1) <= releasable_R1`, `sum(drawn_from_R2) <= releasable_R2`, `valve_transfer_R2_to_Z3 <= 4.0`).
6. **Raw vs cleaned readings:** Raw readings are never overwritten in SQLite. API reading responses will include both raw `flow_m3h` and computed `clean_flow_m3h` plus `quality` (`ok | missing | suspect`).
7. **Error contract:** All API errors return `{code, message, how_to_fix}` via FastAPI exception handlers registered in `app/main.py`.
8. **Auth disclaimer:** Demo role switcher (`operator`, `technician`, `resident`) is client-side state passed via header/query for workflow UX only; it is not real authentication.
9. **Python & Node versions:** Built with Python 3.14 and Node 26 (using `pyproject.toml` / `requirements.txt` and `package-lock.json`).
