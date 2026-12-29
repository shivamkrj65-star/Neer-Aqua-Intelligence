"""Demand forecast and rolling 30-day backtest (SPEC.md section 8.2)."""

from dataclasses import dataclass
from datetime import date, timedelta

import numpy as np
import pandas as pd
from sklearn.linear_model import Ridge


@dataclass(frozen=True)
class ForecastPoint:
    target_date: date
    p10_ml: float
    p50_ml: float
    p90_ml: float


@dataclass(frozen=True)
class ZoneForecastResult:
    zone_id: str
    method: str  # weekday_median_8w | weekday_median_plus_ridge
    baseline_mape_pct: float
    corrected_mape_pct: float
    active_mape_pct: float
    explanation: str
    points: list[ForecastPoint]


def _compute_mape_pct(actuals: list[float], preds: list[float]) -> float:
    pairs = [(a, p) for a, p in zip(actuals, preds) if a > 0.05]
    if not pairs:
        return 0.0
    errors = [abs(a - p) / a for a, p in pairs]
    return round(float(np.mean(errors) * 100.0), 2)


def _baseline_for_date(
    dates_arr: list[date],
    weekdays_arr: np.ndarray,
    demands_arr: np.ndarray,
    target_date: date,
) -> float:
    """Median demand of the same weekday over the last 8 weeks prior to target_date."""
    cutoff_start = target_date - timedelta(days=56)
    target_wd = target_date.weekday()
    same_wd: list[float] = []
    all_past: list[float] = []
    for d, wd, val in zip(dates_arr, weekdays_arr, demands_arr):
        if d >= target_date:
            break
        all_past.append(float(val))
        if d >= cutoff_start and int(wd) == target_wd:
            same_wd.append(float(val))
    if same_wd:
        return float(np.median(same_wd))
    return float(np.median(all_past)) if all_past else 0.0


def build_zone_forecast(
    zone_id: str,
    daily_df: pd.DataFrame,
    as_of_date: date,
    horizon_days: int = 14,
    backtest_days: int = 30,
) -> ZoneForecastResult:
    """Forecast daily demand (ML/day) using only data strictly before each origin.

    Expected columns in daily_df: date, demand_ml, temp_c, rain_mm.
    """
    df = daily_df.copy()
    df = df[df["date"] <= as_of_date].sort_values("date").reset_index(drop=True)
    dates_arr: list[date] = list(df["date"])
    weekdays_arr = np.array([d.weekday() for d in dates_arr], dtype=int)
    demands_arr = df["demand_ml"].to_numpy(dtype=float)
    temps_arr = df["temp_c"].to_numpy(dtype=float)
    rains_arr = df["rain_mm"].to_numpy(dtype=float)

    # Precompute baseline for every historical date strictly using prior dates
    hist_baselines = np.array(
        [_baseline_for_date(dates_arr, weekdays_arr, demands_arr, d) for d in dates_arr],
        dtype=float,
    )
    n = len(dates_arr)
    start_idx = max(14, n - backtest_days)

    actuals: list[float] = []
    base_preds: list[float] = []
    ridge_preds: list[float] = []
    residuals_base: list[float] = []
    residuals_ridge: list[float] = []

    for idx in range(start_idx, n):
        actual_ml = float(demands_arr[idx])
        b_pred = float(hist_baselines[idx])
        actuals.append(actual_ml)
        base_preds.append(b_pred)
        residuals_base.append(actual_ml - b_pred)

        # Fit ridge regression strictly on past rows (indices < idx, up to 56 days)
        win_start = max(0, idx - 56)
        if idx - win_start >= 21:
            past_errors = demands_arr[win_start:idx] - hist_baselines[win_start:idx]
            X_train = np.column_stack([temps_arr[win_start:idx], rains_arr[win_start:idx]])
            model = Ridge(alpha=1.0)
            model.fit(X_train, past_errors)
            X_test = np.array([[float(temps_arr[idx]), float(rains_arr[idx])]])
            corr = float(model.predict(X_test)[0])
            r_pred = max(0.0, b_pred + corr)
        else:
            r_pred = b_pred

        ridge_preds.append(r_pred)
        residuals_ridge.append(actual_ml - r_pred)

    base_mape = _compute_mape_pct(actuals, base_preds)
    corr_mape = _compute_mape_pct(actuals, ridge_preds)

    use_ridge = corr_mape < base_mape and n >= 28
    if use_ridge:
        method = "weekday_median_plus_ridge"
        active_mape = corr_mape
        active_residuals = residuals_ridge
        explanation = (
            f"Weather-adjusted model beat baseline in the 30-day rolling backtest "
            f"({corr_mape:.2f}% vs {base_mape:.2f}% MAPE)."
        )
    else:
        method = "weekday_median_8w"
        active_mape = base_mape
        active_residuals = residuals_base
        explanation = (
            f"Using 8-week weekday median baseline ({base_mape:.2f}% MAPE); "
            f"weather adjustment ({corr_mape:.2f}% MAPE) did not improve accuracy."
        )

    ridge_model: Ridge | None = None
    if use_ridge:
        win_start = max(0, n - 56)
        recent_err = demands_arr[win_start:n] - hist_baselines[win_start:n]
        X_recent = np.column_stack([temps_arr[win_start:n], rains_arr[win_start:n]])
        ridge_model = Ridge(alpha=1.0)
        ridge_model.fit(X_recent, recent_err)

    if active_residuals:
        q10 = float(np.percentile(active_residuals, 10))
        q90 = float(np.percentile(active_residuals, 90))
    else:
        q10, q90 = -0.2, 0.2

    avg_temp_c = float(np.mean(temps_arr[-7:])) if n else 28.0
    avg_rain_mm = float(np.mean(rains_arr[-7:])) if n else 0.0

    points: list[ForecastPoint] = []
    for step in range(1, horizon_days + 1):
        target_d = as_of_date + timedelta(days=step)
        b_val = _baseline_for_date(dates_arr, weekdays_arr, demands_arr, target_d)
        if ridge_model is not None:
            corr = float(ridge_model.predict(np.array([[avg_temp_c, avg_rain_mm]]))[0])
            p50 = max(0.0, b_val + corr)
        else:
            p50 = max(0.0, b_val)

        p10 = max(0.0, min(p50, p50 + q10))
        p90 = max(p50, p50 + q90)
        points.append(
            ForecastPoint(
                target_date=target_d,
                p10_ml=round(p10, 3),
                p50_ml=round(p50, 3),
                p90_ml=round(p90, 3),
            )
        )

    return ZoneForecastResult(
        zone_id=zone_id,
        method=method,
        baseline_mape_pct=base_mape,
        corrected_mape_pct=corr_mape,
        active_mape_pct=active_mape,
        explanation=explanation,
        points=points,
    )
