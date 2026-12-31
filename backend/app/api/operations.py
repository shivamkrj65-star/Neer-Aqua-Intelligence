"""Overview, alert dispatch, tasks, scenarios, audit log, and CSV report endpoints."""

import csv
import io
import json
import time
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, ConfigDict, Field
from sqlmodel import Session, select

from app.core.clock import get_clock
from app.core.database import get_session
from app.models.tables import Alert, Audit, Plan, Reading, Source, Task, Zone
from app.services.analytics import (
    compute_all_shortages,
    compute_zone_forecast,
    detect_and_sync_alerts,
    serialize_shortage,
)
from app.sim.scenarios import SCENARIO_NAMES, apply_scenario, get_scenario_state

router = APIRouter(prefix="/api", tags=["operations"])

_OVERVIEW_CACHE: dict[str, object] = {"key": None, "ts": 0.0, "payload": None}
_OVERVIEW_TTL_SEC = 120.0


def invalidate_overview_cache() -> None:
    _OVERVIEW_CACHE["key"] = None
    _OVERVIEW_CACHE["ts"] = 0.0
    _OVERVIEW_CACHE["payload"] = None


class DispatchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    assignee: str = Field(default="Field Crew A", min_length=1, max_length=64)


class TaskUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    status: Literal["open", "in_progress", "found_leak", "no_leak"]
    finding: Optional[str] = None
    photo_path: Optional[str] = None


@router.get("/overview")
def get_overview(session: Session = Depends(get_session)) -> dict:
    now = get_clock().now()
    scenario = get_scenario_state()
    cache_key = (now.isoformat(), scenario.active_name, scenario.inflow_multiplier, scenario.demand_multiplier)
    if (
        _OVERVIEW_CACHE["key"] == cache_key
        and _OVERVIEW_CACHE["payload"] is not None
        and (time.monotonic() - float(_OVERVIEW_CACHE["ts"])) < _OVERVIEW_TTL_SEC
    ):
        cached = dict(_OVERVIEW_CACHE["payload"])  # type: ignore[arg-type]
        cached["clock"] = get_clock().snapshot().to_dict()
        return cached

    detect_and_sync_alerts(session)
    shortages = compute_all_shortages(
        session,
        inflow_multiplier=scenario.inflow_multiplier,
        demand_multiplier=scenario.demand_multiplier,
    )
    zones = session.exec(select(Zone).order_by(Zone.priority, Zone.id)).all()
    open_alerts = session.exec(
        select(Alert).where(Alert.status != "resolved").order_by(Alert.opened_at.desc())
    ).all()
    latest_plan = session.exec(select(Plan).order_by(Plan.id.desc()).limit(1)).first()

    # Build worst-problem-first headline sentence
    critical_shortage = next((s for s in shortages if s.severity == "critical"), None)
    watch_shortage = next((s for s in shortages if s.severity == "watch"), None)
    burst_alert = next((a for a in open_alerts if a.kind == "burst"), None)
    leak_alert = next((a for a in open_alerts if a.kind == "leak"), None)

    if burst_alert:
        zname = next((z.name for z in zones if z.id == burst_alert.zone_id), burst_alert.zone_id)
        headline = f"Burst suspected in {zname}. Dispatch a crew immediately."
        headline_severity = "critical"
    elif critical_shortage and critical_shortage.median_first_shortage_day is not None:
        headline = (
            f"{critical_shortage.source_name}: shortage likely in "
            f"{critical_shortage.median_first_shortage_day} days."
        )
        headline_severity = "critical"
    elif leak_alert:
        zname = next((z.name for z in zones if z.id == leak_alert.zone_id), leak_alert.zone_id)
        headline = f"Suspected leak in {zname}. Night flow stayed above threshold for 3 nights."
        headline_severity = "watch"
    elif watch_shortage and watch_shortage.median_first_shortage_day is not None:
        headline = (
            f"{watch_shortage.source_name}: watch — shortage possible in "
            f"{watch_shortage.median_first_shortage_day} days."
        )
        headline_severity = "watch"
    else:
        headline = "All reservoirs and zones are operating within normal range."
        headline_severity = "normal"

    # Build zone table sorted by severity
    sev_rank = {"critical": 0, "watch": 1, "normal": 2}
    zone_rows = []
    for z in zones:
        latest = session.exec(
            select(Reading)
            .where(Reading.zone_id == z.id, Reading.ts <= now)
            .order_by(Reading.ts.desc())
            .limit(1)
        ).first()
        fc = compute_zone_forecast(session, z.id, horizon_days=1)
        expected_m3h = (fc.points[0].p50_ml * 1000.0 / 24.0) if fc.points else 100.0
        now_m3h = latest.flow_m3h if (latest and latest.flow_m3h is not None) else None
        diff_pct = (
            round(((now_m3h - expected_m3h) / expected_m3h) * 100.0, 1)
            if (now_m3h is not None and expected_m3h > 0)
            else None
        )
        z_alerts = [a for a in open_alerts if a.zone_id == z.id]
        if any(a.severity == "critical" for a in z_alerts):
            status = "critical"
        elif z_alerts:
            status = "watch"
        else:
            status = "normal"
        zone_rows.append(
            {
                "id": z.id,
                "name": z.name,
                "population": z.population,
                "type": z.type,
                "priority": z.priority,
                "source_id": z.source_id,
                "pipe_condition": z.pipe_condition,
                "now_m3h": round(now_m3h, 1) if now_m3h is not None else None,
                "expected_m3h": round(expected_m3h, 1),
                "diff_pct": diff_pct,
                "status": status,
                "open_alert_count": len(z_alerts),
            }
        )
    zone_rows.sort(key=lambda r: (sev_rank.get(r["status"], 9), r["priority"], r["id"]))

    payload = {
        "clock": get_clock().snapshot().to_dict(),
        "scenario": scenario.active_name,
        "simulated_data": True,
        "headline": headline,
        "headline_severity": headline_severity,
        "sources": [serialize_shortage(s) for s in shortages],
        "zones": zone_rows,
        "needs_action": [
            {
                "id": a.id,
                "kind": a.kind,
                "zone_id": a.zone_id,
                "severity": a.severity,
                "status": a.status,
                "opened_at": a.opened_at.isoformat(),
                "evidence": json.loads(a.evidence_json) if a.evidence_json else {},
            }
            for a in open_alerts[:8]
        ],
        "latest_plan": {
            "id": latest_plan.id,
            "status": latest_plan.status,
            "date": latest_plan.date.isoformat(),
        }
        if latest_plan
        else None,
    }
    _OVERVIEW_CACHE["key"] = cache_key
    _OVERVIEW_CACHE["ts"] = time.monotonic()
    _OVERVIEW_CACHE["payload"] = payload
    return payload


@router.post("/alerts/{alert_id}/dispatch")
def dispatch_alert(
    alert_id: int,
    payload: DispatchRequest = DispatchRequest(),
    session: Session = Depends(get_session),
) -> dict:
    alert = session.get(Alert, alert_id)
    if alert is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "ALERT_NOT_FOUND",
                "message": f"Alert {alert_id} does not exist.",
                "how_to_fix": "Refresh alerts from GET /api/alerts and try again.",
            },
        )
    now = get_clock().now()
    task = Task(
        alert_id=alert.id,
        assignee=payload.assignee,
        status="open",
        updated_at=now,
    )
    alert.status = "dispatched"
    session.add(task)
    session.flush()
    session.add(
        Audit(
            ts=now,
            actor="operator",
            action="alert_dispatched",
            object=f"alert:{alert.id}",
            after_json=json.dumps({"task_id": task.id, "assignee": payload.assignee}),
        )
    )
    session.commit()
    invalidate_overview_cache()
    session.refresh(task)
    return {
        "task_id": task.id,
        "alert_id": alert.id,
        "assignee": task.assignee,
        "status": task.status,
        "updated_at": task.updated_at.isoformat(),
    }


@router.get("/tasks")
def list_tasks(session: Session = Depends(get_session)) -> dict:
    tasks = session.exec(select(Task).order_by(Task.updated_at.desc())).all()
    alerts = {a.id: a for a in session.exec(select(Alert)).all()}
    zones = {z.id: z for z in session.exec(select(Zone)).all()}
    items = []
    for t in tasks:
        al = alerts.get(t.alert_id)
        z = zones.get(al.zone_id) if al else None
        items.append(
            {
                "id": t.id,
                "alert_id": t.alert_id,
                "zone_id": al.zone_id if al else None,
                "zone_name": z.name if z else None,
                "alert_kind": al.kind if al else None,
                "severity": al.severity if al else "watch",
                "evidence": json.loads(al.evidence_json) if (al and al.evidence_json) else {},
                "assignee": t.assignee,
                "status": t.status,
                "finding": t.finding,
                "photo_path": t.photo_path,
                "updated_at": t.updated_at.isoformat(),
            }
        )
    return {"count": len(items), "tasks": items}


@router.patch("/tasks/{task_id}")
def update_task(
    task_id: int,
    payload: TaskUpdateRequest,
    session: Session = Depends(get_session),
) -> dict:
    task = session.get(Task, task_id)
    if task is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "TASK_NOT_FOUND",
                "message": f"Task {task_id} was not found.",
                "how_to_fix": "List valid tasks via GET /api/tasks.",
            },
        )
    now = get_clock().now()
    before_status = task.status
    task.status = payload.status
    if payload.finding is not None:
        task.finding = payload.finding
    if payload.photo_path is not None:
        task.photo_path = payload.photo_path
    task.updated_at = now

    if payload.status in ("found_leak", "no_leak"):
        alert = session.get(Alert, task.alert_id)
        if alert is not None:
            alert.status = "resolved"
            alert.closed_at = now

    session.add(
        Audit(
            ts=now,
            actor="technician",
            action="task_updated",
            object=f"task:{task.id}",
            before_json=json.dumps({"status": before_status}),
            after_json=json.dumps({"status": task.status, "finding": task.finding}),
        )
    )
    session.commit()
    invalidate_overview_cache()
    return {
        "id": task.id,
        "status": task.status,
        "finding": task.finding,
        "updated_at": task.updated_at.isoformat(),
    }


@router.post("/scenarios/{name}")
def run_scenario(name: str, session: Session = Depends(get_session)) -> dict:
    if name not in SCENARIO_NAMES:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "INVALID_SCENARIO",
                "message": f"Unknown scenario '{name}'.",
                "how_to_fix": f"Use one of: {', '.join(SCENARIO_NAMES)}.",
            },
        )
    result = apply_scenario(session, name)
    invalidate_overview_cache()
    return result


@router.get("/audit")
def list_audit(
    limit: int = Query(default=100, ge=1, le=500),
    action: Optional[str] = Query(default=None),
    session: Session = Depends(get_session),
) -> dict:
    stmt = select(Audit).order_by(Audit.id.desc()).limit(limit)
    if action:
        stmt = stmt.where(Audit.action == action)
    rows = session.exec(stmt).all()
    return {
        "count": len(rows),
        "events": [
            {
                "id": r.id,
                "ts": r.ts.isoformat(),
                "actor": r.actor,
                "action": r.action,
                "object": r.object,
                "before_json": r.before_json,
                "after_json": r.after_json,
            }
            for r in rows
        ],
    }


@router.get("/reports/weekly.csv")
def export_weekly_csv(session: Session = Depends(get_session)) -> StreamingResponse:
    events = session.exec(select(Audit).order_by(Audit.id.desc()).limit(200)).all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "timestamp", "actor", "action", "object", "after"])
    for e in events:
        writer.writerow([e.id, e.ts.isoformat(), e.actor, e.action, e.object, e.after_json or ""])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=neer-weekly-report.csv"},
    )
