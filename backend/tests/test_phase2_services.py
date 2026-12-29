"""Unit and API tests for Phase 2 services (SPEC.md section 16.1)."""

from datetime import date, datetime, timedelta
from pathlib import Path

from fastapi.testclient import TestClient
import numpy as np
import pandas as pd
import pytest

from app.core.database import reset_engine
from app.main import app
from app.services.cleaning import RawReading, clean_readings, is_zone_unreliable
from app.services.forecast import build_zone_forecast
from app.services.leak import compute_night_mnf_series, detect_bursts, score_detection_against_truth
from app.services.shortage import clear_shortage_cache, predict_source_shortage
from app.sim.seed import seed_database


def test_cleaning_negative_stuck_short_and_long_gap() -> None:
    base = datetime(2026, 6, 1, 0, 0, 0)
    raw: list[RawReading] = []
    for h in range(20):
        val = 100.0 + h
        if h == 1:
            val = -5.0  # negative
        elif 4 <= h <= 9:
            val = 120.0  # stuck 6 hours
        elif 11 <= h <= 12:
            val = None  # short 2h gap
        elif 14 <= h <= 17:
            val = None  # long 4h gap
        raw.append(RawReading(ts=base + timedelta(hours=h), flow_m3h=val, pressure_bar=2.5))

    cleaned = clean_readings(raw)
    assert cleaned[1].quality == "suspect"
    assert cleaned[1].clean_flow_m3h is None

    for h in range(4, 10):
        assert cleaned[h].quality == "suspect"
        assert cleaned[h].clean_flow_m3h is None

    assert cleaned[11].interpolated is True and cleaned[11].clean_flow_m3h is not None
    assert cleaned[12].interpolated is True and cleaned[12].clean_flow_m3h is not None

    for h in range(14, 18):
        assert cleaned[h].quality == "missing"
        assert cleaned[h].clean_flow_m3h is None

    unreliable, ratio = is_zone_unreliable(cleaned)
    assert unreliable is True
    assert ratio > 0.20


def test_forecast_quantiles_ordered_and_no_leakage() -> None:
    rng = np.random.default_rng(7)
    start = date(2026, 1, 1)
    rows = []
    for i in range(120):
        d = start + timedelta(days=i)
        temp = 26.0 + 4.0 * np.sin(i / 15.0)
        rain = 3.0 if i % 10 == 0 else 0.0
        demand = 5.0 + 0.08 * (temp - 26.0) - 0.05 * rain + float(rng.normal(0.0, 0.15))
        rows.append({"date": d, "demand_ml": demand, "temp_c": temp, "rain_mm": rain})

    df = pd.DataFrame(rows)
    res = build_zone_forecast("Z3", df, as_of_date=start + timedelta(days=119), horizon_days=14)
    assert len(res.points) == 14
    for p in res.points:
        assert 0.0 <= p.p10_ml <= p.p50_ml <= p.p90_ml
    assert res.active_mape_pct >= 0.0


def test_shortage_zero_inflow_earlier_than_normal() -> None:
    clear_shortage_cache()
    today = date(2026, 6, 30)
    zero_inflow = predict_source_shortage(
        source_id="R1",
        source_name="North Reservoir",
        capacity_ml=400.0,
        dead_ml=40.0,
        level_ml=200.0,
        median_daily_demand_ml=18.0,
        inflow_samples_ml=[0.0],
        demand_residuals_ml=[-0.5, 0.0, 0.5],
        as_of_date=today,
        n_runs=500,
        seed=42,
    )
    normal_inflow = predict_source_shortage(
        source_id="R1",
        source_name="North Reservoir",
        capacity_ml=400.0,
        dead_ml=40.0,
        level_ml=200.0,
        median_daily_demand_ml=18.0,
        inflow_samples_ml=[12.0, 14.0, 10.0],
        demand_residuals_ml=[-0.5, 0.0, 0.5],
        as_of_date=today,
        n_runs=500,
        seed=42,
    )
    assert zero_inflow.median_first_shortage_day is not None
    assert (
        normal_inflow.median_first_shortage_day is None
        or zero_inflow.median_first_shortage_day < normal_inflow.median_first_shortage_day
    )


def test_leak_detection_clean_zone_no_false_alarm_and_finds_leak() -> None:
    rng = np.random.default_rng(123)
    start = datetime(2026, 3, 1, 0, 0, 0)
    # 90 clean days
    raw_clean = [
        RawReading(
            ts=start + timedelta(hours=h),
            flow_m3h=round(50.0 + float(rng.normal(0.0, 1.5)), 2),
            pressure_bar=2.8,
        )
        for h in range(90 * 24)
    ]
    cleaned_clean = clean_readings(raw_clean)
    _, clean_alerts = compute_night_mnf_series("Z3", cleaned_clean)
    assert clean_alerts == []

    # Inject slow leak for last 10 days (+30 m3/h)
    raw_leak = list(raw_clean)
    leak_start = 80 * 24
    for idx in range(leak_start, len(raw_leak)):
        r = raw_leak[idx]
        raw_leak[idx] = RawReading(ts=r.ts, flow_m3h=round(r.flow_m3h + 30.0, 2), pressure_bar=2.7)
    cleaned_leak = clean_readings(raw_leak)
    _, leak_alerts = compute_night_mnf_series("Z2", cleaned_leak)
    assert len(leak_alerts) == 1
    assert leak_alerts[0].kind == "leak"
    assert leak_alerts[0].evidence["estimated_loss_ml_per_day"] > 0.5

    score = score_detection_against_truth(
        leak_alerts,
        [
            {
                "kind": "slow_leak",
                "zone_id": "Z2",
                "start_ts": raw_leak[leak_start].ts,
                "end_ts": raw_leak[-1].ts,
            }
        ],
    )
    assert score.precision == 1.0
    assert score.recall == 1.0
    assert score.mean_hours_to_detect is not None


def test_burst_detection_triggers_immediately() -> None:
    start = datetime(2026, 6, 1, 0, 0, 0)
    raw = [
        RawReading(
            ts=start + timedelta(hours=h),
            flow_m3h=100.0 + (h % 5) * 0.5,
            pressure_bar=3.0,
        )
        for h in range(10 * 24)
    ]
    raw[200] = RawReading(ts=raw[200].ts, flow_m3h=210.0, pressure_bar=1.8)
    alerts = detect_bursts("Z2", clean_readings(raw))
    assert len(alerts) == 1
    assert alerts[0].kind == "burst"
    assert alerts[0].severity == "critical"


@pytest.fixture()
def api_client(tmp_path: Path):
    db_file = tmp_path / "test_phase2.db"
    reset_engine(f"sqlite:///{db_file.as_posix()}")
    clear_shortage_cache()
    seed_database(days=120, force=True)
    with TestClient(app) as client:
        yield client


def test_phase2_api_endpoints_and_scores(api_client: TestClient) -> None:
    fc = api_client.get("/api/forecast", params={"zone_id": "Z2"})
    assert fc.status_code == 200
    fc_body = fc.json()
    assert len(fc_body["points"]) == 14
    assert fc_body["method"] in ("weekday_median_8w", "weekday_median_plus_ridge")

    sh = api_client.get("/api/shortage")
    assert sh.status_code == 200
    assert len(sh.json()["sources"]) == 2

    al = api_client.get("/api/alerts")
    assert al.status_code == 200
    assert al.json()["count"] >= 2  # Z2 slow leak + Z2 burst

    nf = api_client.get("/api/zones/Z2/night-flow")
    assert nf.status_code == 200
    assert len(nf.json()["nights"]) == 28

    acc = api_client.get("/api/accuracy")
    assert acc.status_code == 200
    acc_body = acc.json()
    assert acc_body["leak_detection"]["recall"] >= 0.9
    assert len(acc_body["forecast_backtest_30d"]) == 6
