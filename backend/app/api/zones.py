"""Zone listing, detail, and raw reading series endpoints."""

from datetime import datetime, timedelta
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlmodel import Session, select

from app.core.clock import get_clock
from app.core.database import get_session
from app.models.tables import Reading, Zone
from app.schemas.phase1 import (
    ReadingPointResponse,
    ZoneReadingsResponse,
    ZoneSummaryResponse,
)

router = APIRouter(prefix="/api", tags=["zones"])


def _zone_summary(zone: Zone, latest: Optional[Reading]) -> ZoneSummaryResponse:
    return ZoneSummaryResponse(
        id=zone.id,
        name=zone.name,
        population=zone.population,
        type=zone.type,
        priority=zone.priority,
        source_id=zone.source_id,
        min_lpcd=zone.min_lpcd,
        pipe_condition=zone.pipe_condition,
        rated_flow_m3h=zone.rated_flow_m3h,
        latest_flow_m3h=latest.flow_m3h if latest else None,
        latest_pressure_bar=latest.pressure_bar if latest else None,
        latest_ts=latest.ts if latest else None,
    )


@router.get("/zones", response_model=list[ZoneSummaryResponse])
def list_zones(session: Session = Depends(get_session)) -> list[ZoneSummaryResponse]:
    now = get_clock().now()
    zones = session.exec(select(Zone).order_by(Zone.priority, Zone.id)).all()
    results: list[ZoneSummaryResponse] = []
    for zone in zones:
        latest = session.exec(
            select(Reading)
            .where(Reading.zone_id == zone.id, Reading.ts <= now)
            .order_by(Reading.ts.desc())
            .limit(1)
        ).first()
        results.append(_zone_summary(zone, latest))
    return results


@router.get("/zones/{zone_id}", response_model=ZoneSummaryResponse)
def get_zone(zone_id: str, session: Session = Depends(get_session)) -> ZoneSummaryResponse:
    zone = session.get(Zone, zone_id)
    if zone is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "ZONE_NOT_FOUND",
                "message": f"Zone '{zone_id}' does not exist.",
                "how_to_fix": "Use a valid zone ID (Z1 through Z6) from GET /api/zones.",
            },
        )
    now = get_clock().now()
    latest = session.exec(
        select(Reading)
        .where(Reading.zone_id == zone.id, Reading.ts <= now)
        .order_by(Reading.ts.desc())
        .limit(1)
    ).first()
    return _zone_summary(zone, latest)


@router.get("/zones/{zone_id}/readings", response_model=ZoneReadingsResponse)
def get_zone_readings(
    zone_id: str,
    from_ts: Optional[datetime] = Query(default=None, alias="from"),
    to_ts: Optional[datetime] = Query(default=None, alias="to"),
    session: Session = Depends(get_session),
) -> ZoneReadingsResponse:
    zone = session.get(Zone, zone_id)
    if zone is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "ZONE_NOT_FOUND",
                "message": f"Zone '{zone_id}' does not exist.",
                "how_to_fix": "Use a valid zone ID (Z1 through Z6) from GET /api/zones.",
            },
        )

    end = to_ts or get_clock().now()
    start = from_ts or (end - timedelta(days=7))
    if start > end:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "INVALID_TIME_RANGE",
                "message": "'from' timestamp must be earlier than or equal to 'to'.",
                "how_to_fix": "Swap or adjust the 'from' and 'to' ISO timestamps.",
            },
        )

    rows = session.exec(
        select(Reading)
        .where(Reading.zone_id == zone_id, Reading.ts >= start, Reading.ts <= end)
        .order_by(Reading.ts.asc())
    ).all()

    return ZoneReadingsResponse(
        zone_id=zone_id,
        count=len(rows),
        readings=[
            ReadingPointResponse(
                ts=r.ts,
                flow_m3h=r.flow_m3h,
                pressure_bar=r.pressure_bar,
                quality=r.quality,
            )
            for r in rows
        ],
    )
