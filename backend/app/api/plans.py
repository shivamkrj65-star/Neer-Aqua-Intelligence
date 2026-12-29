"""Plan generation, edit validation, approval, and rejection endpoints (SPEC.md §9)."""

from dataclasses import asdict
import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlmodel import Session, select

from app.core.clock import get_clock
from app.core.config import get_settings
from app.core.database import get_session
from app.models.tables import Alert, Allocation, Audit, Plan, Source, Zone
from app.services.allocation import (
    SourceSupplyInput,
    ZoneDemandInput,
    compute_allocation_plan,
)
from app.services.analytics import compute_all_shortages, compute_zone_forecast
from app.sim.city import VALVE_R2_TO_Z3_LIMIT_ML_PER_DAY
from app.sim.scenarios import get_scenario_state

router = APIRouter(prefix="/api", tags=["plans"])


class CreatePlanRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    planning_horizon_days: int = Field(default=14, ge=1, le=60)
    min_lpcd: float = Field(default=70.0, ge=20.0, le=150.0)


class EditAllocationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    allocated_ml: float = Field(..., ge=0.0)
    note: Optional[str] = None


class DecisionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")
    actor: str = Field(default="operator", min_length=1, max_length=64)
    note: Optional[str] = None


def _current_source_signature(session: Session) -> str:
    sources = session.exec(select(Source).order_by(Source.id)).all()
    state = get_scenario_state()
    return json.dumps(
        {
            "levels": {s.id: round(s.level_ml, 2) for s in sources},
            "scenario": state.active_name,
        }
    )


def _load_plan_payload(session: Session, plan: Plan) -> dict:
    allocs = session.exec(
        select(Allocation).where(Allocation.plan_id == plan.id).order_by(Allocation.zone_id)
    ).all()
    zones = {z.id: z for z in session.exec(select(Zone)).all()}
    sources = session.exec(select(Source).order_by(Source.id)).all()
    settings = get_settings()
    shortages = {
        s.source_id: s
        for s in compute_all_shortages(
            session,
            inflow_multiplier=get_scenario_state().inflow_multiplier,
            demand_multiplier=get_scenario_state().demand_multiplier,
        )
    }

    releasable_by_source = {
        s.id: round(
            min(
                s.plant_capacity_ml_per_day,
                max(
                    0.0,
                    (shortages[s.id].usable_ml + shortages[s.id].expected_daily_inflow_ml)
                    / max(1, settings.planning_horizon_days),
                ),
            ),
            3,
        )
        for s in sources
    }

    total_demand = sum(a.demand_ml for a in allocs)
    total_allocated = sum(a.allocated_ml for a in allocs)
    total_releasable = sum(releasable_by_source.values())
    eq_ratio = min(1.0, total_releasable / total_demand) if total_demand > 0 else 1.0

    rows = []
    all_floors_met = True
    for a in allocs:
        z = zones.get(a.zone_id)
        deficit = max(0.0, a.floor_ml - a.allocated_ml)
        floor_met = deficit <= 1e-3
        if not floor_met:
            all_floors_met = False
        lpcd = round((a.allocated_ml * 1_000_000.0) / z.population, 1) if (z and z.population > 0) else None
        pct = round((a.allocated_ml / a.demand_ml) * 100.0, 1) if a.demand_ml > 0 else 100.0
        rows.append(
            {
                "zone_id": a.zone_id,
                "name": z.name if z else a.zone_id,
                "priority": z.priority if z else 2,
                "source_id": z.source_id if z else "R1",
                "demand_ml": round(a.demand_ml, 3),
                "floor_ml": round(a.floor_ml, 3),
                "allocated_ml": round(a.allocated_ml, 3),
                "equal_cut_ml": round(a.demand_ml * eq_ratio, 3),
                "pct_of_demand": pct,
                "lpcd_received": lpcd,
                "floor_met": floor_met,
                "deficit_ml": round(deficit, 3),
                "windows": json.loads(a.windows_json) if a.windows_json else [],
                "reasons": json.loads(a.reasons_json) if a.reasons_json else [],
            }
        )

    rows.sort(key=lambda r: (r["priority"], r["zone_id"]))
    return {
        "id": plan.id,
        "date": plan.date.isoformat(),
        "status": plan.status,
        "created_at": plan.created_at.isoformat(),
        "decided_by": plan.decided_by,
        "decided_at": plan.decided_at.isoformat() if plan.decided_at else None,
        "note": plan.note,
        "releasable_by_source": releasable_by_source,
        "total_releasable_ml": round(total_releasable, 3),
        "total_demand_ml": round(total_demand, 3),
        "total_allocated_ml": round(total_allocated, 3),
        "gap_ml": round(max(0.0, total_demand - total_releasable), 3),
        "all_floors_met": all_floors_met,
        "allocations": rows,
    }


@router.get("/plans")
def list_plans(session: Session = Depends(get_session)) -> dict:
    plans = session.exec(select(Plan).order_by(Plan.id.desc()).limit(20)).all()
    return {
        "plans": [
            {
                "id": p.id,
                "date": p.date.isoformat(),
                "status": p.status,
                "created_at": p.created_at.isoformat(),
                "decided_by": p.decided_by,
                "decided_at": p.decided_at.isoformat() if p.decided_at else None,
                "note": p.note,
            }
            for p in plans
        ]
    }


@router.post("/plans")
def create_plan_draft(
    payload: CreatePlanRequest = CreatePlanRequest(),
    session: Session = Depends(get_session),
) -> dict:
    now = get_clock().now()
    scenario = get_scenario_state()
    shortages = compute_all_shortages(
        session,
        inflow_multiplier=scenario.inflow_multiplier,
        demand_multiplier=scenario.demand_multiplier,
    )
    source_rows = {s.id: s for s in session.exec(select(Source)).all()}
    source_inputs = {
        sh.source_id: SourceSupplyInput(
            source_id=sh.source_id,
            name=sh.source_name,
            usable_ml=sh.usable_ml,
            expected_inflow_ml=sh.expected_daily_inflow_ml,
            plant_capacity_ml_per_day=source_rows[sh.source_id].plant_capacity_ml_per_day,
            days_of_cover=sh.days_of_cover,
        )
        for sh in shortages
    }

    open_leaks = session.exec(select(Alert).where(Alert.kind == "leak", Alert.status == "open")).all()
    leak_by_zone: dict[str, float] = {}
    for al in open_leaks:
        ev = json.loads(al.evidence_json) if al.evidence_json else {}
        leak_by_zone[al.zone_id] = max(
            leak_by_zone.get(al.zone_id, 0.0), float(ev.get("estimated_loss_ml_per_day", 0.0))
        )

    zone_rows = session.exec(select(Zone).order_by(Zone.priority, Zone.id)).all()
    zone_inputs: list[ZoneDemandInput] = []
    for z in zone_rows:
        fc = compute_zone_forecast(session, z.id, horizon_days=1)
        demand_ml = (fc.points[0].p50_ml if fc.points else 2.0) * scenario.demand_multiplier
        zone_inputs.append(
            ZoneDemandInput(
                zone_id=z.id,
                name=z.name,
                population=z.population,
                zone_type=z.type,
                priority=z.priority,
                source_id=z.source_id,
                demand_ml=round(demand_ml, 3),
                rated_flow_m3h=z.rated_flow_m3h,
                min_lpcd=payload.min_lpcd,
                suspected_leak_ml_per_day=leak_by_zone.get(z.id, 0.0),
            )
        )

    result = compute_allocation_plan(
        zones=zone_inputs,
        sources=source_inputs,
        planning_horizon_days=payload.planning_horizon_days,
        min_lpcd=payload.min_lpcd,
        valve_r2_to_z3_limit_ml=VALVE_R2_TO_Z3_LIMIT_ML_PER_DAY,
    )

    sig = _current_source_signature(session)
    plan = Plan(
        date=now.date(),
        status="draft",
        created_at=now,
        note=None,
    )
    session.add(plan)
    session.flush()

    for item in result.allocations:
        session.add(
            Allocation(
                plan_id=plan.id,
                zone_id=item.zone_id,
                demand_ml=item.demand_ml,
                floor_ml=item.floor_ml,
                allocated_ml=item.allocated_ml,
                windows_json=json.dumps([asdict(w) for w in item.windows]),
                reasons_json=json.dumps(item.reasons),
            )
        )

    session.add(
        Audit(
            ts=now,
            actor="system",
            action="plan_created",
            object=f"plan:{plan.id}",
            after_json=sig,
        )
    )
    session.commit()
    session.refresh(plan)
    body = _load_plan_payload(session, plan)
    body["valve_r2_to_z3_ml"] = result.valve_r2_to_z3_ml
    body["total_tankers_suggested"] = result.total_tankers_suggested
    body["restriction_needed"] = result.restriction_needed
    return body


@router.get("/plans/{plan_id}")
def get_plan(plan_id: int, session: Session = Depends(get_session)) -> dict:
    plan = session.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "PLAN_NOT_FOUND",
                "message": f"Plan {plan_id} was not found.",
                "how_to_fix": "Create a draft plan with POST /api/plans first.",
            },
        )
    return _load_plan_payload(session, plan)


@router.patch("/plans/{plan_id}/allocations/{zone_id}")
def edit_allocation(
    plan_id: int,
    zone_id: str,
    payload: EditAllocationRequest,
    session: Session = Depends(get_session),
) -> dict:
    plan = session.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "PLAN_NOT_FOUND",
                "message": f"Plan {plan_id} was not found.",
                "how_to_fix": "Use an existing plan ID.",
            },
        )
    if plan.status != "draft":
        raise HTTPException(
            status_code=409,
            detail={
                "code": "PLAN_LOCKED",
                "message": f"Plan {plan_id} is already {plan.status} and cannot be edited.",
                "how_to_fix": "Generate a new draft plan with POST /api/plans.",
            },
        )
    alloc = session.get(Allocation, (plan_id, zone_id))
    if alloc is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "ALLOCATION_NOT_FOUND",
                "message": f"Allocation for zone '{zone_id}' not found in plan {plan_id}.",
                "how_to_fix": "Use a valid zone ID (Z1..Z6).",
            },
        )

    # Check source over-release refusal
    zone = session.get(Zone, zone_id)
    all_allocs = session.exec(select(Allocation).where(Allocation.plan_id == plan_id)).all()
    all_zones = {z.id: z for z in session.exec(select(Zone)).all()}
    source = session.get(Source, zone.source_id) if zone else None
    if source is not None:
        usable = max(0.0, source.level_ml - source.dead_ml)
        shortages = {s.source_id: s for s in compute_all_shortages(session, inflow_multiplier=get_scenario_state().inflow_multiplier)}
        exp_inflow = shortages[source.id].expected_daily_inflow_ml if source.id in shortages else 0.0
        max_rel = min(source.plant_capacity_ml_per_day, (usable + exp_inflow) / 14.0)
        # Allow R2->Z3 valve slack for Z3
        if zone_id == "Z3":
            max_rel += VALVE_R2_TO_Z3_LIMIT_ML_PER_DAY
        new_source_total = sum(
            payload.allocated_ml if a.zone_id == zone_id else a.allocated_ml
            for a in all_allocs
            if all_zones[a.zone_id].source_id == source.id
        )
        if new_source_total > max_rel + 0.05:
            raise HTTPException(
                status_code=400,
                detail={
                    "code": "OVER_RELEASE_REFUSED",
                    "message": f"Edit brings {source.name} total to {new_source_total:.2f} ML, exceeding releasable limit {max_rel:.2f} ML.",
                    "how_to_fix": "Reduce this zone or another zone on the same source before saving.",
                },
            )

    if payload.allocated_ml + 1e-3 < alloc.floor_ml and not (payload.note and payload.note.strip()):
        raise HTTPException(
            status_code=400,
            detail={
                "code": "NOTE_REQUIRED_BELOW_FLOOR",
                "message": f"Setting {zone_id} to {payload.allocated_ml:.2f} ML drops it below the floor ({alloc.floor_ml:.2f} ML).",
                "how_to_fix": "Provide a written note explaining why this zone is placed below the fairness floor.",
            },
        )

    before_val = alloc.allocated_ml
    alloc.allocated_ml = round(payload.allocated_ml, 3)
    reasons = json.loads(alloc.reasons_json) if alloc.reasons_json else []
    note_text = payload.note.strip() if payload.note else "Adjusted by operator."
    reasons.append(f"Operator edit: {before_val:.2f} → {alloc.allocated_ml:.2f} ML ({note_text})")
    alloc.reasons_json = json.dumps(reasons)

    session.add(
        Audit(
            ts=get_clock().now(),
            actor="operator",
            action="allocation_edited",
            object=f"plan:{plan_id}:{zone_id}",
            before_json=json.dumps({"allocated_ml": before_val}),
            after_json=json.dumps({"allocated_ml": alloc.allocated_ml, "note": note_text}),
        )
    )
    session.commit()
    return _load_plan_payload(session, plan)


@router.post("/plans/{plan_id}/approve")
def approve_plan(
    plan_id: int,
    payload: DecisionRequest = DecisionRequest(),
    session: Session = Depends(get_session),
) -> dict:
    plan = session.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "PLAN_NOT_FOUND",
                "message": f"Plan {plan_id} was not found.",
                "how_to_fix": "Create a draft plan first.",
            },
        )
    if plan.status != "draft":
        raise HTTPException(
            status_code=409,
            detail={
                "code": "PLAN_ALREADY_DECIDED",
                "message": f"Plan {plan_id} is already {plan.status}.",
                "how_to_fix": "Generate a new draft plan if you need to make a new decision.",
            },
        )

    # Stale plan check against creation audit signature
    creation_audit = session.exec(
        select(Audit).where(Audit.action == "plan_created", Audit.object == f"plan:{plan_id}").limit(1)
    ).first()
    curr_sig = _current_source_signature(session)
    if creation_audit and creation_audit.after_json and creation_audit.after_json != curr_sig:
        raise HTTPException(
            status_code=409,
            detail={
                "code": "STALE_PLAN",
                "message": "Reservoir levels or scenario changed since this draft was generated.",
                "how_to_fix": "Regenerate a fresh draft plan with POST /api/plans and approve that.",
            },
        )

    now = get_clock().now()
    plan.status = "approved"
    plan.decided_by = payload.actor
    plan.decided_at = now
    plan.note = payload.note

    session.add(
        Audit(
            ts=now,
            actor=payload.actor,
            action="plan_approved",
            object=f"plan:{plan_id}",
            before_json=json.dumps({"status": "draft"}),
            after_json=json.dumps({"status": "approved", "note": payload.note}),
        )
    )
    session.commit()
    return _load_plan_payload(session, plan)


@router.post("/plans/{plan_id}/reject")
def reject_plan(
    plan_id: int,
    payload: DecisionRequest,
    session: Session = Depends(get_session),
) -> dict:
    plan = session.get(Plan, plan_id)
    if plan is None:
        raise HTTPException(
            status_code=404,
            detail={
                "code": "PLAN_NOT_FOUND",
                "message": f"Plan {plan_id} was not found.",
                "how_to_fix": "Create a draft plan first.",
            },
        )
    if plan.status != "draft":
        raise HTTPException(
            status_code=409,
            detail={
                "code": "PLAN_ALREADY_DECIDED",
                "message": f"Plan {plan_id} is already {plan.status}.",
                "how_to_fix": "Generate a new draft plan instead.",
            },
        )
    if not payload.note or not payload.note.strip():
        raise HTTPException(
            status_code=400,
            detail={
                "code": "NOTE_REQUIRED",
                "message": "Rejecting a plan requires a short reason.",
                "how_to_fix": "Provide a non-empty 'note' explaining why the plan was rejected.",
            },
        )

    now = get_clock().now()
    plan.status = "rejected"
    plan.decided_by = payload.actor
    plan.decided_at = now
    plan.note = payload.note.strip()

    session.add(
        Audit(
            ts=now,
            actor=payload.actor,
            action="plan_rejected",
            object=f"plan:{plan_id}",
            before_json=json.dumps({"status": "draft"}),
            after_json=json.dumps({"status": "rejected", "note": plan.note}),
        )
    )
    session.commit()
    return _load_plan_payload(session, plan)
