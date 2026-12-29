"""Deterministic 180-day hourly simulator for Neer (SPEC.md section 6.3)."""

from dataclasses import dataclass
from datetime import date, datetime, timedelta
import math

import numpy as np

from app.core.clock import DEFAULT_START_TS
from app.sim.city import HISTORY_DAYS, SOURCES, ZONES, ZoneConfig

# Hour-of-day normalized shapes (mean = 1.0 across 24 hours).
_RAW_SHAPES: dict[str, list[float]] = {
    "residential": [
        0.30, 0.26, 0.25, 0.27, 0.42, 0.85,
        1.70, 2.05, 1.85, 1.25, 0.90, 0.82,
        0.85, 0.78, 0.74, 0.80, 0.95, 1.25,
        1.55, 1.50, 1.20, 0.85, 0.55, 0.36,
    ],
    "commercial": [
        0.22, 0.20, 0.20, 0.20, 0.25, 0.40,
        0.65, 0.85, 1.10, 1.45, 1.80, 1.85,
        1.85, 1.80, 1.80, 1.80, 1.75, 1.60,
        1.00, 0.65, 0.45, 0.35, 0.28, 0.23,
    ],
    "industrial": [
        0.95, 0.93, 0.92, 0.93, 0.96, 1.00,
        1.06, 1.08, 1.06, 1.05, 1.04, 1.02,
        1.00, 0.98, 1.02, 1.06, 1.05, 1.03,
        1.00, 0.98, 0.97, 0.96, 0.95, 0.95,
    ],
    "hospital": [
        0.88, 0.86, 0.85, 0.86, 0.90, 0.96,
        1.04, 1.10, 1.12, 1.12, 1.10, 1.08,
        1.08, 1.06, 1.04, 1.04, 1.04, 1.04,
        1.02, 0.98, 0.94, 0.92, 0.90, 0.89,
    ],
}


def _normalize_shape(values: list[float]) -> np.ndarray:
    arr = np.array(values, dtype=float)
    return arr / arr.mean()


HOUR_SHAPES: dict[str, np.ndarray] = {
    key: _normalize_shape(vals) for key, vals in _RAW_SHAPES.items()
}
HOUR_SHAPES["mixed"] = 0.6 * HOUR_SHAPES["residential"] + 0.4 * HOUR_SHAPES["commercial"]


@dataclass(frozen=True)
class SimulatedDataset:
    start_ts: datetime
    end_ts: datetime
    weather_rows: list[dict]
    inflow_rows: list[dict]
    reading_rows: list[dict]
    truth_faults: list[dict]


def _day_of_week_factor(profile: str, weekday: int) -> float:
    """Return day-of-week multiplier (Monday=0 .. Sunday=6)."""
    if profile == "commercial":
        return 0.35 if weekday == 6 else (0.72 if weekday == 5 else 1.06)
    if profile == "industrial":
        return 0.82 if weekday == 6 else 1.03
    if profile == "hospital":
        return 1.0
    # residential / mixed
    return 1.06 if weekday in (5, 6) else 0.98


def _generate_weather(
    timestamps: list[datetime], rng: np.random.Generator
) -> tuple[list[dict], np.ndarray, np.ndarray]:
    n = len(timestamps)
    temps = np.empty(n, dtype=float)
    rains = np.zeros(n, dtype=float)

    for i, ts in enumerate(timestamps):
        day_of_year = ts.timetuple().tm_yday
        # Seasonal curve peaking near day 150 (late May/June)
        seasonal = 27.0 + 7.5 * math.sin(2.0 * math.pi * (day_of_year - 75) / 365.0)
        diurnal = -4.0 * math.cos(2.0 * math.pi * (ts.hour - 3) / 24.0)
        temps[i] = round(seasonal + diurnal + float(rng.normal(0.0, 1.1)), 2)

        # Rain events become somewhat more common in June
        rain_prob = 0.08 if ts.month >= 6 else 0.03
        if rng.random() < rain_prob:
            rains[i] = round(float(rng.exponential(3.2)), 2)

    rows = [
        {"ts": timestamps[i], "temp_c": float(temps[i]), "rain_mm": float(rains[i])}
        for i in range(n)
    ]
    return rows, temps, rains


def _generate_inflows(
    timestamps: list[datetime], rains: np.ndarray, rng: np.random.Generator
) -> list[dict]:
    daily_rain: dict[date, float] = {}
    for ts, rain in zip(timestamps, rains):
        d = ts.date()
        daily_rain[d] = daily_rain.get(d, 0.0) + float(rain)

    rows: list[dict] = []
    for d in sorted(daily_rain.keys()):
        rain_mm = daily_rain[d]
        for src in SOURCES:
            base = 12.0 if src.id == "R1" else 4.2
            rain_bonus = rain_mm * (0.45 if src.id == "R1" else 0.16)
            noise = float(rng.normal(0.0, 0.8 if src.id == "R1" else 0.3))
            volume = max(0.5, round(base + rain_bonus + noise, 3))
            rows.append({"source_id": src.id, "date": d, "volume_ml": volume})
    return rows


def _generate_zone_series(
    zone: ZoneConfig,
    timestamps: list[datetime],
    temps: np.ndarray,
    rains: np.ndarray,
    rng: np.random.Generator,
) -> tuple[np.ndarray, np.ndarray]:
    n = len(timestamps)
    base_m3h = (zone.base_demand_ml_per_day * 1000.0) / 24.0
    shape = HOUR_SHAPES[zone.profile]
    flows = np.empty(n, dtype=float)
    pressures = np.empty(n, dtype=float)
    base_pressure = 3.2 if zone.pipe_condition == "Good" else (2.7 if zone.pipe_condition == "Fair" else 2.3)

    for i, ts in enumerate(timestamps):
        dow = _day_of_week_factor(zone.profile, ts.weekday())
        temp_effect = 1.0 + max(-0.08, min(0.14, (temps[i] - 26.0) * 0.008))
        rain_effect = 0.96 if rains[i] > 2.0 else 1.0
        noise_scale = 0.025 if zone.profile in ("hospital", "industrial") else 0.04
        noise = max(0.82, min(1.18, float(rng.normal(1.0, noise_scale))))
        flow = base_m3h * shape[ts.hour] * dow * temp_effect * rain_effect * noise
        flows[i] = max(0.5, round(flow, 2))
        # Slight pressure sag during high demand
        press_noise = float(rng.normal(0.0, 0.06))
        pressures[i] = max(0.8, round(base_pressure - 0.18 * (shape[ts.hour] - 1.0) + press_noise, 2))

    return flows, pressures


def generate_city_history(
    seed: int = 42,
    days: int = HISTORY_DAYS,
    end_ts: datetime = DEFAULT_START_TS,
) -> SimulatedDataset:
    """Generate deterministic hourly history and inject labeled faults."""
    rng = np.random.default_rng(seed)
    total_hours = days * 24
    start_ts = end_ts - timedelta(hours=total_hours - 1)
    timestamps = [start_ts + timedelta(hours=i) for i in range(total_hours)]

    weather_rows, temps, rains = _generate_weather(timestamps, rng)
    inflow_rows = _generate_inflows(timestamps, rains, rng)

    zone_flows: dict[str, np.ndarray] = {}
    zone_pressures: dict[str, np.ndarray] = {}
    zone_quality: dict[str, list[str]] = {}
    for zone in ZONES:
        flows, pressures = _generate_zone_series(zone, timestamps, temps, rains, rng)
        zone_flows[zone.id] = flows
        zone_pressures[zone.id] = pressures
        zone_quality[zone.id] = ["ok"] * total_hours

    truth_faults: list[dict] = []

    # 1. Slow leak in Z2 (Old Market): active for the last 12 days (+30 m3/h ~= +0.72 ML/day)
    leak_start_idx = max(0, total_hours - 12 * 24)
    leak_add_m3h = 30.0
    zone_flows["Z2"][leak_start_idx:] = np.round(zone_flows["Z2"][leak_start_idx:] + leak_add_m3h, 2)
    zone_pressures["Z2"][leak_start_idx:] = np.round(
        np.maximum(0.8, zone_pressures["Z2"][leak_start_idx:] - 0.15), 2
    )
    truth_faults.append(
        {
            "kind": "slow_leak",
            "zone_id": "Z2",
            "start_ts": timestamps[leak_start_idx],
            "end_ts": timestamps[-1],
            "magnitude": leak_add_m3h,
            "notes": "Slow main leak raising MNF by ~30 m3/h (~0.72 ML/day).",
        }
    )

    # 2. Sudden burst in Z2 (Old Market): 4-hour event 20 days ago
    burst_start_idx = max(0, total_hours - 20 * 24)
    burst_end_idx = min(total_hours, burst_start_idx + 4)
    zone_flows["Z2"][burst_start_idx:burst_end_idx] = np.round(
        zone_flows["Z2"][burst_start_idx:burst_end_idx] * 2.15, 2
    )
    zone_pressures["Z2"][burst_start_idx:burst_end_idx] = np.round(
        zone_pressures["Z2"][burst_start_idx:burst_end_idx] * 0.62, 2
    )
    truth_faults.append(
        {
            "kind": "burst",
            "zone_id": "Z2",
            "start_ts": timestamps[burst_start_idx],
            "end_ts": timestamps[burst_end_idx - 1],
            "magnitude": 2.15,
            "notes": "Sudden burst: flow 2.15x expected, pressure down ~38%.",
        }
    )

    # 3. Stuck sensor in Z4 (Hill Extension): 10 consecutive identical hours
    stuck_start_idx = max(0, total_hours - 30 * 24 + 5)
    stuck_end_idx = min(total_hours, stuck_start_idx + 10)
    stuck_value = float(zone_flows["Z4"][stuck_start_idx])
    zone_flows["Z4"][stuck_start_idx:stuck_end_idx] = stuck_value
    truth_faults.append(
        {
            "kind": "stuck_sensor",
            "zone_id": "Z4",
            "start_ts": timestamps[stuck_start_idx],
            "end_ts": timestamps[stuck_end_idx - 1],
            "magnitude": stuck_value,
            "notes": "Sensor frozen at constant flow for 10 hours.",
        }
    )

    # 4. Missing hours in Z3 (Riverside Colony): 2h short gap and 6h long gap
    short_gap_idx = max(0, total_hours - 15 * 24 + 10)
    long_gap_idx = max(0, total_hours - 8 * 24 + 12)
    reading_rows: list[dict] = []

    short_gap_set = set(range(short_gap_idx, min(total_hours, short_gap_idx + 2)))
    long_gap_set = set(range(long_gap_idx, min(total_hours, long_gap_idx + 6)))

    truth_faults.append(
        {
            "kind": "missing_hours",
            "zone_id": "Z3",
            "start_ts": timestamps[short_gap_idx],
            "end_ts": timestamps[min(total_hours - 1, short_gap_idx + 1)],
            "magnitude": 2.0,
            "notes": "Short 2-hour telemetry gap (interpolable).",
        }
    )
    truth_faults.append(
        {
            "kind": "missing_hours",
            "zone_id": "Z3",
            "start_ts": timestamps[long_gap_idx],
            "end_ts": timestamps[min(total_hours - 1, long_gap_idx + 5)],
            "magnitude": 6.0,
            "notes": "Long 6-hour telemetry gap (must stay missing).",
        }
    )

    # 5. One negative reading in Z4 (Hill Extension)
    neg_idx = max(0, total_hours - 10 * 24 + 14)
    zone_flows["Z4"][neg_idx] = -12.5
    truth_faults.append(
        {
            "kind": "negative_reading",
            "zone_id": "Z4",
            "start_ts": timestamps[neg_idx],
            "end_ts": timestamps[neg_idx],
            "magnitude": -12.5,
            "notes": "Single negative flow spike from meter glitch.",
        }
    )

    for zone in ZONES:
        flows = zone_flows[zone.id]
        pressures = zone_pressures[zone.id]
        for i in range(total_hours):
            if zone.id == "Z3" and (i in short_gap_set or i in long_gap_set):
                reading_rows.append(
                    {
                        "zone_id": zone.id,
                        "ts": timestamps[i],
                        "flow_m3h": None,
                        "pressure_bar": None,
                        "quality": "missing",
                    }
                )
            else:
                reading_rows.append(
                    {
                        "zone_id": zone.id,
                        "ts": timestamps[i],
                        "flow_m3h": float(flows[i]),
                        "pressure_bar": float(pressures[i]),
                        "quality": "ok",
                    }
                )

    return SimulatedDataset(
        start_ts=start_ts,
        end_ts=end_ts,
        weather_rows=weather_rows,
        inflow_rows=inflow_rows,
        reading_rows=reading_rows,
        truth_faults=truth_faults,
    )
