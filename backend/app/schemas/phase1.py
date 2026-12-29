"""Request and response schemas for Phase 1 APIs."""

from datetime import datetime
from typing import Literal, Optional

from pydantic import BaseModel, ConfigDict, Field


class ClockActionRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: Literal["play", "pause", "step", "reset"]
    days: int = Field(default=1, ge=1, le=30)


class ClockResponse(BaseModel):
    now: datetime
    playing: bool
    speed_hours_per_sec: float


class ZoneSummaryResponse(BaseModel):
    id: str
    name: str
    population: int
    type: str
    priority: int
    source_id: str
    min_lpcd: float
    pipe_condition: str
    rated_flow_m3h: float
    latest_flow_m3h: Optional[float] = None
    latest_pressure_bar: Optional[float] = None
    latest_ts: Optional[datetime] = None


class ReadingPointResponse(BaseModel):
    ts: datetime
    flow_m3h: Optional[float]
    pressure_bar: Optional[float]
    quality: str


class ZoneReadingsResponse(BaseModel):
    zone_id: str
    count: int
    readings: list[ReadingPointResponse]
