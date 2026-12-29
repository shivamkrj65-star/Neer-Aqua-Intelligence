"""Demo scenario state and effects (SPEC.md section 11.4)."""

from dataclasses import dataclass

from sqlmodel import Session, select

from app.core.clock import get_clock
from app.models.tables import Alert, Audit, Reading, Source
from app.services.shortage import clear_shortage_cache
from app.sim.seed import seed_database


@dataclass
class ScenarioState:
    active_name: str = "normal"
    demand_multiplier: float = 1.0
    inflow_multiplier: float = 1.0
    temp_delta_c: float = 0.0


_STATE = ScenarioState()


def get_scenario_state() -> ScenarioState:
    return _STATE


def reset_scenario_state() -> ScenarioState:
    global _STATE
    _STATE = ScenarioState()
    return _STATE


SCENARIO_NAMES = ("heatwave", "failed_monsoon", "burst_z2", "sensor_fail_z4", "reset")


def apply_scenario(session: Session, name: str) -> dict:
    """Apply one of the demo scenarios and write an audit log entry."""
    global _STATE
    now = get_clock().now()
    before = {
        "active": _STATE.active_name,
        "demand_multiplier": _STATE.demand_multiplier,
        "inflow_multiplier": _STATE.inflow_multiplier,
    }

    if name == "reset":
        seed_database(engine=session.get_bind(), force=True)
        reset_scenario_state()
        clear_shortage_cache()
        summary = "Reset simulation, reservoir levels, and scenarios to default."
    elif name == "heatwave":
        _STATE = ScenarioState(active_name="heatwave", demand_multiplier=1.18, inflow_multiplier=0.85, temp_delta_c=5.0)
        clear_shortage_cache()
        summary = "Heatwave active: +5°C for 7 days, demand +18%, inflow -15%."
    elif name == "failed_monsoon":
        _STATE = ScenarioState(active_name="failed_monsoon", demand_multiplier=1.05, inflow_multiplier=0.30, temp_delta_c=1.0)
        # Draw reservoirs slightly to make the shortage shift immediately clear in the demo
        r1 = session.get(Source, "R1")
        if r1 is not None:
            r1.level_ml = max(r1.dead_ml + 5.0, round(r1.level_ml * 0.78, 2))
        clear_shortage_cache()
        summary = "Failed monsoon active: reservoir inflow reduced to 30% of normal."
    elif name == "burst_z2":
        _STATE.active_name = "burst_z2"
        latest = session.exec(
            select(Reading).where(Reading.zone_id == "Z2", Reading.ts <= now).order_by(Reading.ts.desc()).limit(1)
        ).first()
        if latest is not None:
            base_flow = latest.flow_m3h if (latest.flow_m3h and latest.flow_m3h > 0) else 250.0
            base_press = latest.pressure_bar if (latest.pressure_bar and latest.pressure_bar > 0) else 2.3
            latest.flow_m3h = round(base_flow * 2.2, 2)
            latest.pressure_bar = round(base_press * 0.62, 2)
            latest.quality = "ok"
        session.add(
            Alert(
                kind="burst",
                zone_id="Z2",
                severity="critical",
                opened_at=now,
                evidence_json='{"method": "scenario_burst_z2", "flow_ratio": 2.2, "pressure_drop_pct": 38.0}',
                status="open",
            )
        )
        summary = "Burst main triggered in Z2 Old Market (flow 2.2× expected, pressure down 38%)."
    elif name == "sensor_fail_z4":
        _STATE.active_name = "sensor_fail_z4"
        rows = session.exec(
            select(Reading).where(Reading.zone_id == "Z4", Reading.ts <= now).order_by(Reading.ts.desc()).limit(10)
        ).all()
        for r in rows:
            r.flow_m3h = 112.4
        session.add(
            Alert(
                kind="sensor",
                zone_id="Z4",
                severity="watch",
                opened_at=now,
                evidence_json='{"method": "stuck_sensor_10h", "frozen_value_m3h": 112.4}',
                status="open",
            )
        )
        summary = "Sensor stuck at 112.4 m³/h for 10 hours in Z4 Hill Extension."
    else:
        raise ValueError(name)

    after = {
        "active": _STATE.active_name,
        "demand_multiplier": _STATE.demand_multiplier,
        "inflow_multiplier": _STATE.inflow_multiplier,
    }
    session.add(
        Audit(
            ts=get_clock().now(),
            actor="operator",
            action=f"scenario_{name}",
            object="simulation",
            before_json=str(before),
            after_json=str(after),
        )
    )
    session.commit()
    return {"scenario": name, "summary": summary, "state": after}
