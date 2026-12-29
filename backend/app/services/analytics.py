"""Database-backed analytics helpers connecting cleaning, forecast, shortage, and leak services."""

from dataclasses import asdict
from datetime import datetime, timedelta
import json
from typing import Optional

import numpy as np
import pandas as pd
from sqlmodel import Session, select

from app.core.clock import get_clock
from app.models.tables import Alert, Inflow, Reading, Source, TruthFault, Weather, Zone
from app.services.cleaning import CleanedReading, RawReading, clean_readings, is_zone_unreliable
from app.services.forecast import ZoneForecastResult, build_zone_forecast
from app.services.leak import (
    DetectedAlert,
    DetectionScore,
    NightMNFPoint,
    compute_night_mnf_series,
    detect_bursts,
    score_detection_against_truth,
)
from app.services.shortage import SourceShortageResult, predict_source_shortage


def load_cleaned_zone_readings(
    session: Session,
    zone_id: str,
    end_ts: Optional[datetime] = None,
    days: Optional[int] = None,
) -> list[CleanedReading]:
    """Load raw readings from SQLite and return computed cleaned readings."""
    end = end_ts or get_clock().now()
    stmt = select(Reading).where(Reading.zone_id == zone_id, Reading.ts <= end)
    if days is not None:
        stmt = stmt.where(Reading.ts >= end - timedelta(days=days))
    stmt = stmt.order_by(Reading.ts.asc())
    rows = session.exec(stmt).all()
    raw = [
        RawReading(ts=r.ts, flow_m3h=r.flow_m3h, pressure_bar=r.pressure_bar, quality=r.quality)
        for r in rows
    ]
    return clean_readings(raw)


def _daily_frame_for_zone(
    cleaned: list[CleanedReading],
    weather_rows: list[Weather],
) -> pd.DataFrame:
    weather_by_ts = {w.ts: w for w in weather_rows}
    buckets: dict = {}
    for r in cleaned:
        d = r.ts.date()
        entry = buckets.setdefault(d, {"flows": [], "temps": [], "rains": []})
        if r.clean_flow_m3h is not None:
            entry["flows"].append(r.clean_flow_m3h)
        w = weather_by_ts.get(r.ts)
        if w is not None:
            entry["temps"].append(w.temp_c)
            entry["rains"].append(w.rain_mm)

    records = []
    for d in sorted(buckets.keys()):
        b = buckets[d]
        if len(b["flows"]) >= 18:
            mean_flow_m3h = float(np.mean(b["flows"]))
            records.append(
                {
                    "date": d,
                    "demand_ml": round(mean_flow_m3h * 24.0 / 1000.0, 3),
                    "temp_c": float(np.mean(b["temps"])) if b["temps"] else 28.0,
                    "rain_mm": float(np.sum(b["rains"])) if b["rains"] else 0.0,
                }
            )
    return pd.DataFrame(records)


def compute_zone_forecast(session: Session, zone_id: str, horizon_days: int = 14) -> ZoneForecastResult:
    now = get_clock().now()
    cleaned = load_cleaned_zone_readings(session, zone_id, end_ts=now)
    weather_rows = session.exec(select(Weather).where(Weather.ts <= now).order_by(Weather.ts.asc())).all()
    daily_df = _daily_frame_for_zone(cleaned, weather_rows)
    return build_zone_forecast(zone_id, daily_df, as_of_date=now.date(), horizon_days=horizon_days)


def compute_all_shortages(
    session: Session,
    inflow_multiplier: float = 1.0,
    demand_multiplier: float = 1.0,
) -> list[SourceShortageResult]:
    now = get_clock().now()
    sources = session.exec(select(Source).order_by(Source.id)).all()
    zones = session.exec(select(Zone)).all()
    weather_rows = session.exec(select(Weather).where(Weather.ts <= now).order_by(Weather.ts.asc())).all()

    results: list[SourceShortageResult] = []
    for src in sources:
        src_zones = [z for z in zones if z.source_id == src.id]
        total_demand = 0.0
        combined_residuals: list[float] = []
        for z in src_zones:
            cleaned = load_cleaned_zone_readings(session, z.id, end_ts=now, days=60)
            df = _daily_frame_for_zone(cleaned, weather_rows)
            if len(df) >= 7:
                med = float(df["demand_ml"].tail(28).median())
                total_demand += med
                res = (df["demand_ml"].tail(28) - med).tolist()
                if not combined_residuals:
                    combined_residuals = res
                else:
                    n = min(len(combined_residuals), len(res))
                    combined_residuals = [combined_residuals[i] + res[i] for i in range(n)]

        inflows = session.exec(
            select(Inflow).where(Inflow.source_id == src.id, Inflow.date <= now.date()).order_by(Inflow.date.desc()).limit(60)
        ).all()
        inflow_samples = [float(i.volume_ml) for i in inflows] or [0.0]

        results.append(
            predict_source_shortage(
                source_id=src.id,
                source_name=src.name,
                capacity_ml=src.capacity_ml,
                dead_ml=src.dead_ml,
                level_ml=src.level_ml,
                median_daily_demand_ml=total_demand,
                inflow_samples_ml=inflow_samples,
                demand_residuals_ml=combined_residuals,
                as_of_date=now.date(),
                horizon_days=14,
                n_runs=500,
                seed=42,
                inflow_multiplier=inflow_multiplier,
                demand_multiplier=demand_multiplier,
            )
        )
    return results


def detect_and_sync_alerts(session: Session) -> tuple[list[DetectedAlert], DetectionScore, dict[str, list[NightMNFPoint]]]:
    """Run leak & burst detection across all zones, persist new alerts, and score against truth."""
    now = get_clock().now()
    zones = session.exec(select(Zone).order_by(Zone.id)).all()
    all_detected: list[DetectedAlert] = []
    mnf_by_zone: dict[str, list[NightMNFPoint]] = {}

    for z in zones:
        cleaned = load_cleaned_zone_readings(session, z.id, end_ts=now)
        unreliable, _ = is_zone_unreliable(cleaned[-24:])
        mnf_points, leak_alerts = compute_night_mnf_series(
            zone_id=z.id,
            cleaned=cleaned,
            is_industrial=(z.type.lower() == "industrial"),
        )
        mnf_by_zone[z.id] = mnf_points
        burst_alerts = detect_bursts(zone_id=z.id, cleaned=cleaned)

        if not unreliable:
            all_detected.extend(leak_alerts)
        all_detected.extend(burst_alerts)

    # Sync into Alert table idempotently by (kind, zone_id, opened_at)
    existing = session.exec(select(Alert)).all()
    existing_keys = {(a.kind, a.zone_id, a.opened_at) for a in existing}
    for det in all_detected:
        key = (det.kind, det.zone_id, det.opened_at)
        if key not in existing_keys:
            session.add(
                Alert(
                    kind=det.kind,
                    zone_id=det.zone_id,
                    severity=det.severity,
                    opened_at=det.opened_at,
                    evidence_json=json.dumps(det.evidence),
                    status="open",
                )
            )
            existing_keys.add(key)
    session.commit()

    truth_rows = session.exec(select(TruthFault)).all()
    truth_dicts = [
        {
            "kind": t.kind,
            "zone_id": t.zone_id,
            "start_ts": t.start_ts,
            "end_ts": t.end_ts,
            "magnitude": t.magnitude,
        }
        for t in truth_rows
    ]
    score = score_detection_against_truth(all_detected, truth_dicts)
    return all_detected, score, mnf_by_zone


def serialize_shortage(res: SourceShortageResult) -> dict:
    return {
        "source_id": res.source_id,
        "source_name": res.source_name,
        "capacity_ml": res.capacity_ml,
        "dead_ml": res.dead_ml,
        "level_ml": res.level_ml,
        "usable_ml": res.usable_ml,
        "median_daily_demand_ml": res.median_daily_demand_ml,
        "expected_daily_inflow_ml": res.expected_daily_inflow_ml,
        "days_of_cover": res.days_of_cover,
        "shortage_threshold_ml": res.shortage_threshold_ml,
        "prob_within_7d": res.prob_within_7d,
        "prob_within_14d": res.prob_within_14d,
        "median_first_shortage_day": res.median_first_shortage_day,
        "severity": res.severity,
        "days": [
            {
                "date": d.date.isoformat(),
                "day_offset": d.day_offset,
                "probability": d.probability,
                "p10_usable_ml": d.p10_usable_ml,
                "p50_usable_ml": d.p50_usable_ml,
                "p90_usable_ml": d.p90_usable_ml,
            }
            for d in res.days
        ],
    }


def serialize_forecast(res: ZoneForecastResult) -> dict:
    return {
        "zone_id": res.zone_id,
        "method": res.method,
        "baseline_mape_pct": res.baseline_mape_pct,
        "corrected_mape_pct": res.corrected_mape_pct,
        "active_mape_pct": res.active_mape_pct,
        "explanation": res.explanation,
        "points": [
            {
                "target_date": p.target_date.isoformat(),
                "p10_ml": p.p10_ml,
                "p50_ml": p.p50_ml,
                "p90_ml": p.p90_ml,
            }
            for p in res.points
        ],
    }


def serialize_score(score: DetectionScore) -> dict:
    return asdict(score)
