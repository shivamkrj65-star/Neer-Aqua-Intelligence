"""Phase 2 API endpoints: forecast, shortage, alerts, night-flow, and accuracy scores."""

import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, select

from app.core.database import get_session
from app.models.tables import Alert, Zone
from app.services.analytics import (
    compute_all_shortages,
    compute_zone_forecast,
    detect_and_sync_alerts,
    serialize_forecast,
    serialize_score,
    serialize_shortage,
)

router = APIRouter(prefix="/api", tags=["analytics"])


@router.get("/forecast")
def get_forecast(
    zone_id: str = Query(..., description="Zone ID (e.g. Z1..Z6)"),
    session: Session = Depends(get_session),
) -> dict:
    if session.get(Zone, zone_id) is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "ZONE_NOT_FOUND",
                "message": f"Zone '{zone_id}' does not exist.",
                "how_to_fix": "Use a valid zone ID (Z1 through Z6) from GET /api/zones.",
            },
        )
    res = compute_zone_forecast(session, zone_id=zone_id, horizon_days=14)
    return serialize_forecast(res)


@router.get("/shortage")
def get_shortage(session: Session = Depends(get_session)) -> dict:
    results = compute_all_shortages(session)
    return {
        "note": "days_of_cover ignores inflow; 14-day probabilities include 500 sampled demand/inflow runs.",
        "sources": [serialize_shortage(r) for r in results],
    }


@router.get("/alerts")
def get_alerts(
    status: Optional[str] = Query(default=None),
    session: Session = Depends(get_session),
) -> dict:
    detect_and_sync_alerts(session)
    stmt = select(Alert).order_by(Alert.opened_at.desc())
    if status:
        stmt = stmt.where(Alert.status == status)
    rows = session.exec(stmt).all()
    return {
        "count": len(rows),
        "alerts": [
            {
                "id": a.id,
                "kind": a.kind,
                "zone_id": a.zone_id,
                "severity": a.severity,
                "opened_at": a.opened_at.isoformat(),
                "closed_at": a.closed_at.isoformat() if a.closed_at else None,
                "evidence": json.loads(a.evidence_json) if a.evidence_json else {},
                "status": a.status,
            }
            for a in rows
        ],
    }


@router.get("/zones/{zone_id}/night-flow")
def get_zone_night_flow(zone_id: str, session: Session = Depends(get_session)) -> dict:
    if session.get(Zone, zone_id) is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "ZONE_NOT_FOUND",
                "message": f"Zone '{zone_id}' does not exist.",
                "how_to_fix": "Use a valid zone ID (Z1 through Z6) from GET /api/zones.",
            },
        )
    _, _, mnf_by_zone = detect_and_sync_alerts(session)
    pts = mnf_by_zone.get(zone_id, [])[-28:]
    return {
        "zone_id": zone_id,
        "nights": [
            {
                "date": p.date.isoformat(),
                "mnf_m3h": p.mnf_m3h,
                "baseline_m3h": p.baseline_m3h,
                "threshold_m3h": p.threshold_m3h,
                "triggered": p.triggered,
                "is_weekend": p.is_weekend,
            }
            for p in pts
        ],
    }


@router.get("/accuracy")
def get_accuracy(session: Session = Depends(get_session)) -> dict:
    _, score, _ = detect_and_sync_alerts(session)
    zones = session.exec(select(Zone).order_by(Zone.id)).all()
    forecast_scores = []
    for z in zones:
        fc = compute_zone_forecast(session, zone_id=z.id, horizon_days=14)
        forecast_scores.append(
            {
                "zone_id": z.id,
                "name": z.name,
                "method": fc.method,
                "baseline_mape_pct": fc.baseline_mape_pct,
                "corrected_mape_pct": fc.corrected_mape_pct,
                "active_mape_pct": fc.active_mape_pct,
            }
        )
    return {
        "simulated_data": True,
        "leak_detection": serialize_score(score),
        "forecast_backtest_30d": forecast_scores,
    }
