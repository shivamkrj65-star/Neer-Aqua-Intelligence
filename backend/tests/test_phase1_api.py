"""API tests for Phase 1 endpoints using an isolated temporary SQLite DB."""

from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from app.core.database import reset_engine
from app.main import app
from app.sim.seed import seed_database


@pytest.fixture()
def client(tmp_path: Path):
    db_file = tmp_path / "test_neer.db"
    reset_engine(f"sqlite:///{db_file.as_posix()}")
    seed_database(days=40, force=True)
    with TestClient(app) as test_client:
        yield test_client


def test_list_zones_and_detail(client: TestClient) -> None:
    res = client.get("/api/zones")
    assert res.status_code == 200
    zones = res.json()
    assert len(zones) == 6
    assert zones[0]["id"] == "Z1"
    assert zones[0]["latest_flow_m3h"] is not None

    detail = client.get("/api/zones/Z2")
    assert detail.status_code == 200
    assert detail.json()["name"] == "Old Market"

    missing = client.get("/api/zones/Z99")
    assert missing.status_code == 404
    assert missing.json()["code"] == "ZONE_NOT_FOUND"


def test_zone_readings_and_invalid_range(client: TestClient) -> None:
    res = client.get("/api/zones/Z3/readings")
    assert res.status_code == 200
    body = res.json()
    assert body["zone_id"] == "Z3"
    assert body["count"] > 0

    bad = client.get(
        "/api/zones/Z3/readings",
        params={"from": "2026-06-30T10:00:00", "to": "2026-06-29T10:00:00"},
    )
    assert bad.status_code == 400
    assert bad.json()["code"] == "INVALID_TIME_RANGE"


def test_clock_api_and_unknown_field_rejected(client: TestClient) -> None:
    initial = client.get("/api/clock").json()
    assert initial["playing"] is False

    stepped = client.post("/api/clock", json={"action": "step", "days": 2})
    assert stepped.status_code == 200
    assert stepped.json()["now"] != initial["now"]

    bad_payload = client.post("/api/clock", json={"action": "pause", "unknown": 123})
    assert bad_payload.status_code == 422
    assert bad_payload.json()["code"] == "VALIDATION_ERROR"

    reset = client.post("/api/clock", json={"action": "reset"})
    assert reset.status_code == 200
    assert reset.json()["now"] == initial["now"]
