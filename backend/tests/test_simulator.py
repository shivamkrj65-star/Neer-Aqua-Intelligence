"""Unit tests for the deterministic city simulator and clock."""

from datetime import timedelta

from app.core.clock import DEFAULT_START_TS, SimClock
from app.sim.city import SOURCES, ZONES
from app.sim.generator import generate_city_history


def test_same_seed_produces_identical_dataset() -> None:
    ds1 = generate_city_history(seed=42, days=35, end_ts=DEFAULT_START_TS)
    ds2 = generate_city_history(seed=42, days=35, end_ts=DEFAULT_START_TS)

    assert len(ds1.reading_rows) == len(ds2.reading_rows) == 6 * 35 * 24
    assert ds1.weather_rows == ds2.weather_rows
    assert ds1.inflow_rows == ds2.inflow_rows
    assert ds1.reading_rows == ds2.reading_rows
    assert ds1.truth_faults == ds2.truth_faults


def test_different_seed_changes_values() -> None:
    ds1 = generate_city_history(seed=42, days=10, end_ts=DEFAULT_START_TS)
    ds2 = generate_city_history(seed=99, days=10, end_ts=DEFAULT_START_TS)

    assert ds1.reading_rows[0]["flow_m3h"] != ds2.reading_rows[0]["flow_m3h"]


def test_injected_faults_present() -> None:
    ds = generate_city_history(seed=42, days=40, end_ts=DEFAULT_START_TS)
    kinds = {f["kind"] for f in ds.truth_faults}
    assert {"slow_leak", "burst", "stuck_sensor", "missing_hours", "negative_reading"} <= kinds

    # Exactly one negative reading in Z4
    neg_readings = [
        r for r in ds.reading_rows if r["zone_id"] == "Z4" and r["flow_m3h"] is not None and r["flow_m3h"] < 0
    ]
    assert len(neg_readings) == 1

    # Missing hours in Z3 (2h + 6h = 8 rows)
    missing_z3 = [r for r in ds.reading_rows if r["zone_id"] == "Z3" and r["quality"] == "missing"]
    assert len(missing_z3) == 8


def test_city_config_matches_spec() -> None:
    assert len(SOURCES) == 2
    assert len(ZONES) == 6
    assert {s.id for s in SOURCES} == {"R1", "R2"}
    assert {z.id for z in ZONES} == {"Z1", "Z2", "Z3", "Z4", "Z5", "Z6"}
    z1 = next(z for z in ZONES if z.id == "Z1")
    assert z1.priority == 1


def test_sim_clock_controls() -> None:
    clock = SimClock(start_ts=DEFAULT_START_TS)
    assert clock.now() == DEFAULT_START_TS
    assert clock.snapshot().playing is False

    snap = clock.step(hours=24)
    assert snap.now == DEFAULT_START_TS + timedelta(days=1)

    snap_reset = clock.reset()
    assert snap_reset.now == DEFAULT_START_TS
    assert snap_reset.playing is False
