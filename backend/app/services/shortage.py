"""Monte Carlo shortage prediction for reservoirs (SPEC.md section 8.3)."""

from dataclasses import dataclass
from datetime import date, timedelta
from typing import Optional

import numpy as np


@dataclass(frozen=True)
class ShortageDayProb:
    date: date
    day_offset: int
    probability: float
    p10_usable_ml: float
    p50_usable_ml: float
    p90_usable_ml: float


@dataclass(frozen=True)
class SourceShortageResult:
    source_id: str
    source_name: str
    capacity_ml: float
    dead_ml: float
    level_ml: float
    usable_ml: float
    median_daily_demand_ml: float
    expected_daily_inflow_ml: float
    days_of_cover: float  # ignores inflow — state explicitly in UI tooltip
    shortage_threshold_ml: float  # 3 days of median demand
    prob_within_7d: float
    prob_within_14d: float
    median_first_shortage_day: Optional[int]
    severity: str  # critical | watch | normal
    days: list[ShortageDayProb]


_SHORTAGE_CACHE: dict[tuple, SourceShortageResult] = {}


def clear_shortage_cache() -> None:
    _SHORTAGE_CACHE.clear()


def predict_source_shortage(
    source_id: str,
    source_name: str,
    capacity_ml: float,
    dead_ml: float,
    level_ml: float,
    median_daily_demand_ml: float,
    inflow_samples_ml: list[float],
    demand_residuals_ml: list[float],
    as_of_date: date,
    losses_ml_per_day: float = 0.0,
    horizon_days: int = 14,
    n_runs: int = 500,
    seed: int = 42,
    inflow_multiplier: float = 1.0,
    demand_multiplier: float = 1.0,
) -> SourceShortageResult:
    """Run 500 simulated storage futures over 14 days."""
    eff_demand = max(0.1, median_daily_demand_ml * demand_multiplier)
    scaled_inflows = [max(0.0, x * inflow_multiplier) for x in inflow_samples_ml] or [0.0]
    res_arr = np.array(demand_residuals_ml if demand_residuals_ml else [0.0], dtype=float)
    inflow_arr = np.array(scaled_inflows, dtype=float)

    cache_key = (
        source_id,
        round(level_ml, 3),
        round(eff_demand, 3),
        round(losses_ml_per_day, 3),
        as_of_date,
        round(float(inflow_arr.mean()), 3),
        round(float(inflow_arr.std()), 3),
        round(float(res_arr.std()), 3),
        horizon_days,
        n_runs,
        seed,
    )
    if cache_key in _SHORTAGE_CACHE:
        return _SHORTAGE_CACHE[cache_key]

    rng = np.random.default_rng(seed)
    usable_start_ml = max(0.0, level_ml - dead_ml)
    shortage_threshold_ml = 3.0 * eff_demand
    days_of_cover = usable_start_ml / eff_demand if eff_demand > 0 else 999.0

    # Vectorized simulation: shape (n_runs, horizon_days)
    levels = np.full(n_runs, level_ml, dtype=float)
    first_shortage_day = np.full(n_runs, -1, dtype=int)
    day_results: list[ShortageDayProb] = []

    for d in range(1, horizon_days + 1):
        inflow_draw = rng.choice(inflow_arr, size=n_runs, replace=True)
        res_draw = rng.choice(res_arr, size=n_runs, replace=True)
        released = np.maximum(0.0, eff_demand + res_draw)
        levels = np.clip(levels + inflow_draw - released - losses_ml_per_day, 0.0, capacity_ml)
        usable = np.maximum(0.0, levels - dead_ml)
        is_short = usable < shortage_threshold_ml

        newly_short = is_short & (first_shortage_day == -1)
        first_shortage_day[newly_short] = d

        # Cumulative shortage probability by day d
        prob = float(np.mean(first_shortage_day != -1))
        day_results.append(
            ShortageDayProb(
                date=as_of_date + timedelta(days=d),
                day_offset=d,
                probability=round(prob, 4),
                p10_usable_ml=round(float(np.percentile(usable, 10)), 2),
                p50_usable_ml=round(float(np.percentile(usable, 50)), 2),
                p90_usable_ml=round(float(np.percentile(usable, 90)), 2),
            )
        )

    short_runs = first_shortage_day[first_shortage_day != -1]
    median_first_day = int(np.median(short_runs)) if len(short_runs) > 0 else None
    prob_7d = day_results[min(6, len(day_results) - 1)].probability
    prob_14d = day_results[-1].probability

    if prob_7d >= 0.60:
        severity = "critical"
    elif prob_7d >= 0.25:
        severity = "watch"
    else:
        severity = "normal"

    result = SourceShortageResult(
        source_id=source_id,
        source_name=source_name,
        capacity_ml=round(capacity_ml, 2),
        dead_ml=round(dead_ml, 2),
        level_ml=round(level_ml, 2),
        usable_ml=round(usable_start_ml, 2),
        median_daily_demand_ml=round(eff_demand, 3),
        expected_daily_inflow_ml=round(float(inflow_arr.mean()), 3),
        days_of_cover=round(days_of_cover, 1),
        shortage_threshold_ml=round(shortage_threshold_ml, 2),
        prob_within_7d=prob_7d,
        prob_within_14d=prob_14d,
        median_first_shortage_day=median_first_day,
        severity=severity,
        days=day_results,
    )
    _SHORTAGE_CACHE[cache_key] = result
    return result
