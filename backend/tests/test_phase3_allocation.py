"""Allocation invariant tests and Phase 3 API tests (SPEC.md §8.5 & §16.2)."""

from pathlib import Path

from fastapi.testclient import TestClient
import numpy as np
import pytest

from app.core.database import reset_engine
from app.main import app
from app.services.allocation import (
    SourceSupplyInput,
    ZoneDemandInput,
    compute_allocation_plan,
)
from app.services.shortage import clear_shortage_cache
from app.sim.scenarios import reset_scenario_state
from app.sim.seed import seed_database


def _sample_zones() -> list[ZoneDemandInput]:
    return [
        ZoneDemandInput("Z1", "Civil Hospital", 6000, "Critical", 1, "R1", 1.2, 110.0),
        ZoneDemandInput("Z2", "Old Market", 42000, "Mixed", 2, "R1", 5.67, 520.0, suspected_leak_ml_per_day=0.72),
        ZoneDemandInput("Z3", "Riverside Colony", 58000, "Residential", 2, "R1", 7.83, 700.0),
        ZoneDemandInput("Z4", "Hill Extension", 31000, "Residential, tail end", 2, "R1", 4.185, 380.0),
        ZoneDemandInput("Z5", "Tech Park", 12000, "Commercial", 3, "R2", 2.6, 280.0),
        ZoneDemandInput("Z6", "Industrial Estate", 4000, "Industrial", 3, "R2", 3.1, 220.0),
    ]


def test_allocation_invariants_random_inputs() -> None:
    rng = np.random.default_rng(42)
    zones = _sample_zones()

    for _ in range(50):
        r1_usable = float(rng.uniform(5.0, 350.0))
        r2_usable = float(rng.uniform(5.0, 110.0))
        r1_inflow = float(rng.uniform(0.0, 15.0))
        r2_inflow = float(rng.uniform(0.0, 6.0))
        sources = {
            "R1": SourceSupplyInput("R1", "North Reservoir", r1_usable, r1_inflow, 35.0, r1_usable / 18.8),
            "R2": SourceSupplyInput("R2", "East Tank Farm", r2_usable, r2_inflow, 12.0, r2_usable / 5.7),
        }

        plan_a = compute_allocation_plan(zones, sources, planning_horizon_days=14, min_lpcd=70.0)
        plan_b = compute_allocation_plan(zones, sources, planning_horizon_days=14, min_lpcd=70.0)
        # Determinism
        assert plan_a == plan_b

        # Source capacity and valve invariants
        for sid, drawn in plan_a.drawn_by_source.items():
            assert drawn <= plan_a.releasable_by_source[sid] + 1e-2
        assert 0.0 <= plan_a.valve_r2_to_z3_ml <= 4.0 + 1e-6

        # Bounds per zone
        for a in plan_a.allocations:
            assert 0.0 <= a.allocated_ml <= a.demand_ml + 1e-3

        # Monotonicity: lower supply never increases any zone's allocation
        tighter = {
            "R1": SourceSupplyInput("R1", "North Reservoir", r1_usable * 0.75, r1_inflow * 0.75, 35.0, 5.0),
            "R2": SourceSupplyInput("R2", "East Tank Farm", r2_usable * 0.75, r2_inflow * 0.75, 12.0, 5.0),
        }
        plan_tight = compute_allocation_plan(zones, tighter, planning_horizon_days=14, min_lpcd=70.0)
        for a_hi, a_lo in zip(plan_a.allocations, plan_tight.allocations):
            assert a_lo.allocated_ml <= a_hi.allocated_ml + 1e-2


def test_floors_impossible_flags_deficit_and_tankers() -> None:
    zones = _sample_zones()
    sources = {
        "R1": SourceSupplyInput("R1", "North Reservoir", 20.0, 0.0, 35.0, 1.0),
        "R2": SourceSupplyInput("R2", "East Tank Farm", 10.0, 0.0, 12.0, 1.5),
    }
    plan = compute_allocation_plan(zones, sources, planning_horizon_days=14, min_lpcd=70.0)
    assert plan.all_floors_met is False
    assert plan.total_deficit_ml > 0.0
    assert plan.total_tankers_suggested > 0
    assert any("Floor cannot be met" in r for a in plan.allocations for r in a.reasons)


@pytest.fixture()
def api_client(tmp_path: Path):
    db_file = tmp_path / "test_phase3.db"
    reset_engine(f"sqlite:///{db_file.as_posix()}")
    clear_shortage_cache()
    reset_scenario_state()
    seed_database(days=120, force=True)
    with TestClient(app) as client:
        yield client


def test_plan_lifecycle_conflicts_and_over_release(api_client: TestClient) -> None:
    ov = api_client.get("/api/overview")
    assert ov.status_code == 200
    assert len(ov.json()["zones"]) == 6
    assert len(ov.json()["sources"]) == 2

    # Create draft plan
    created = api_client.post("/api/plans", json={"planning_horizon_days": 14, "min_lpcd": 70})
    assert created.status_code == 200
    plan = created.json()
    plan_id = plan["id"]
    assert plan["status"] == "draft"

    # Over-release edit refused
    over = api_client.patch(
        f"/api/plans/{plan_id}/allocations/Z2",
        json={"allocated_ml": 99.0, "note": "Too much"},
    )
    assert over.status_code == 400
    assert over.json()["code"] == "OVER_RELEASE_REFUSED"

    # Approve succeeds once, second approve returns conflict
    ok = api_client.post(f"/api/plans/{plan_id}/approve", json={"actor": "operator"})
    assert ok.status_code == 200
    assert ok.json()["status"] == "approved"

    dup = api_client.post(f"/api/plans/{plan_id}/approve", json={"actor": "operator"})
    assert dup.status_code == 409
    assert dup.json()["code"] == "PLAN_ALREADY_DECIDED"


def test_stale_plan_conflict_after_scenario(api_client: TestClient) -> None:
    plan_id = api_client.post("/api/plans", json={}).json()["id"]
    sc = api_client.post("/api/scenarios/failed_monsoon")
    assert sc.status_code == 200

    stale = api_client.post(f"/api/plans/{plan_id}/approve", json={"actor": "operator"})
    assert stale.status_code == 409
    assert stale.json()["code"] == "STALE_PLAN"


def test_dispatch_task_and_audit_log(api_client: TestClient) -> None:
    alerts = api_client.get("/api/alerts").json()["alerts"]
    assert len(alerts) >= 1
    alert_id = alerts[0]["id"]

    disp = api_client.post(f"/api/alerts/{alert_id}/dispatch", json={"assignee": "Crew 1"})
    assert disp.status_code == 200
    task_id = disp.json()["task_id"]

    upd = api_client.patch(
        f"/api/tasks/{task_id}",
        json={"status": "found_leak", "finding": "Replaced cracked valve seal."},
    )
    assert upd.status_code == 200
    assert upd.json()["status"] == "found_leak"

    audit = api_client.get("/api/audit")
    assert audit.status_code == 200
    actions = {e["action"] for e in audit.json()["events"]}
    assert {"alert_dispatched", "task_updated"} <= actions

    csv_res = api_client.get("/api/reports/weekly.csv")
    assert csv_res.status_code == 200
    assert "timestamp,actor,action" in csv_res.text
