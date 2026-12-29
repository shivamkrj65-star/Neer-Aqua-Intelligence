"""SQLModel database tables for Neer (SPEC.md section 7)."""

from datetime import date as DateType
from typing import Optional

from pydantic import NaiveDatetime
from sqlalchemy import Index
from sqlmodel import Field, SQLModel


class Zone(SQLModel, table=True):
    __tablename__ = "zone"

    id: str = Field(primary_key=True)
    name: str
    population: int
    type: str
    priority: int
    source_id: str = Field(foreign_key="source.id")
    min_lpcd: float = 70.0
    pipe_condition: str = "Fair"
    rated_flow_m3h: float = 500.0


class Source(SQLModel, table=True):
    __tablename__ = "source"

    id: str = Field(primary_key=True)
    name: str
    capacity_ml: float
    dead_ml: float
    level_ml: float
    plant_capacity_ml_per_day: float = 35.0


class Reading(SQLModel, table=True):
    __tablename__ = "reading"
    __table_args__ = (Index("ix_reading_zone_ts", "zone_id", "ts"),)

    id: Optional[int] = Field(default=None, primary_key=True)
    zone_id: str = Field(foreign_key="zone.id")
    ts: NaiveDatetime
    flow_m3h: Optional[float] = None
    pressure_bar: Optional[float] = None
    quality: str = "ok"  # ok | missing | suspect


class Weather(SQLModel, table=True):
    __tablename__ = "weather"

    ts: NaiveDatetime = Field(primary_key=True)
    temp_c: float
    rain_mm: float


class Inflow(SQLModel, table=True):
    __tablename__ = "inflow"

    source_id: str = Field(primary_key=True, foreign_key="source.id")
    date: DateType = Field(primary_key=True)
    volume_ml: float


class Forecast(SQLModel, table=True):
    __tablename__ = "forecast"

    id: Optional[int] = Field(default=None, primary_key=True)
    zone_id: str = Field(foreign_key="zone.id", index=True)
    made_at: NaiveDatetime
    target_date: DateType
    p10: float
    p50: float
    p90: float
    method: str


class Alert(SQLModel, table=True):
    __tablename__ = "alert"

    id: Optional[int] = Field(default=None, primary_key=True)
    kind: str  # leak | burst | sensor | shortage
    zone_id: str = Field(foreign_key="zone.id", index=True)
    severity: str  # critical | watch | normal
    opened_at: NaiveDatetime
    closed_at: Optional[NaiveDatetime] = None
    evidence_json: str = "{}"
    status: str = "open"  # open | dispatched | resolved


class Plan(SQLModel, table=True):
    __tablename__ = "plan"

    id: Optional[int] = Field(default=None, primary_key=True)
    date: DateType = Field(index=True)
    status: str = "draft"  # draft | approved | rejected
    created_at: NaiveDatetime
    decided_by: Optional[str] = None
    decided_at: Optional[NaiveDatetime] = None
    note: Optional[str] = None


class Allocation(SQLModel, table=True):
    __tablename__ = "allocation"

    plan_id: int = Field(primary_key=True, foreign_key="plan.id")
    zone_id: str = Field(primary_key=True, foreign_key="zone.id")
    demand_ml: float
    floor_ml: float
    allocated_ml: float
    windows_json: str = "[]"
    reasons_json: str = "[]"


class Task(SQLModel, table=True):
    __tablename__ = "task"

    id: Optional[int] = Field(default=None, primary_key=True)
    alert_id: int = Field(foreign_key="alert.id", index=True)
    assignee: str = "Unassigned"
    status: str = "open"  # open | in_progress | found_leak | no_leak
    finding: Optional[str] = None
    photo_path: Optional[str] = None
    updated_at: NaiveDatetime


class Audit(SQLModel, table=True):
    __tablename__ = "audit"

    id: Optional[int] = Field(default=None, primary_key=True)
    ts: NaiveDatetime = Field(index=True)
    actor: str
    action: str
    object: str
    before_json: Optional[str] = None
    after_json: Optional[str] = None


class TruthFault(SQLModel, table=True):
    """Hidden ground-truth table for scoring leak/anomaly detection."""

    __tablename__ = "truth_fault"

    id: Optional[int] = Field(default=None, primary_key=True)
    kind: str  # slow_leak | burst | stuck_sensor | missing_hours | negative_reading
    zone_id: str = Field(foreign_key="zone.id", index=True)
    start_ts: NaiveDatetime
    end_ts: NaiveDatetime
    magnitude: float = 0.0
    notes: str = ""
