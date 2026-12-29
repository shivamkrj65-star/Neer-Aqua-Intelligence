"""Static city configuration for the Neer simulation (SPEC.md section 6)."""

from dataclasses import dataclass


@dataclass(frozen=True)
class SourceConfig:
    id: str
    name: str
    capacity_ml: float
    dead_ml: float
    start_pct: float
    plant_capacity_ml_per_day: float

    @property
    def start_level_ml(self) -> float:
        return round(self.capacity_ml * self.start_pct, 2)


@dataclass(frozen=True)
class ZoneConfig:
    id: str
    name: str
    population: int
    type: str
    priority: int
    source_id: str
    pipe_condition: str
    base_demand_ml_per_day: float
    rated_flow_m3h: float
    profile: str  # residential | mixed | commercial | industrial | hospital
    min_lpcd: float = 70.0


VALVE_R2_TO_Z3_LIMIT_ML_PER_DAY: float = 4.0
RESIDENTIAL_LPCD: float = 135.0
HISTORY_DAYS: int = 180

SOURCES: tuple[SourceConfig, ...] = (
    SourceConfig(
        id="R1",
        name="North Reservoir",
        capacity_ml=400.0,
        dead_ml=40.0,
        start_pct=0.52,
        plant_capacity_ml_per_day=35.0,
    ),
    SourceConfig(
        id="R2",
        name="East Tank Farm",
        capacity_ml=120.0,
        dead_ml=12.0,
        start_pct=0.68,
        plant_capacity_ml_per_day=12.0,
    ),
)

# Residential demand scaled to ~135 LPCD (population * 135 / 1e6 ML/day).
# Commercial, industrial, and hospital demands are set explicitly per spec.
ZONES: tuple[ZoneConfig, ...] = (
    ZoneConfig(
        id="Z1",
        name="Civil Hospital",
        population=6000,
        type="Critical",
        priority=1,
        source_id="R1",
        pipe_condition="Good",
        base_demand_ml_per_day=1.20,
        rated_flow_m3h=110.0,
        profile="hospital",
    ),
    ZoneConfig(
        id="Z2",
        name="Old Market",
        population=42000,
        type="Mixed",
        priority=2,
        source_id="R1",
        pipe_condition="Poor",
        base_demand_ml_per_day=round(42000 * RESIDENTIAL_LPCD / 1_000_000, 3),  # 5.67 ML/day
        rated_flow_m3h=520.0,
        profile="mixed",
    ),
    ZoneConfig(
        id="Z3",
        name="Riverside Colony",
        population=58000,
        type="Residential",
        priority=2,
        source_id="R1",
        pipe_condition="Fair",
        base_demand_ml_per_day=round(58000 * RESIDENTIAL_LPCD / 1_000_000, 3),  # 7.83 ML/day
        rated_flow_m3h=700.0,
        profile="residential",
    ),
    ZoneConfig(
        id="Z4",
        name="Hill Extension",
        population=31000,
        type="Residential, tail end",
        priority=2,
        source_id="R1",
        pipe_condition="Fair",
        base_demand_ml_per_day=round(31000 * RESIDENTIAL_LPCD / 1_000_000, 3),  # 4.185 ML/day
        rated_flow_m3h=380.0,
        profile="residential",
    ),
    ZoneConfig(
        id="Z5",
        name="Tech Park",
        population=12000,
        type="Commercial",
        priority=3,
        source_id="R2",
        pipe_condition="Good",
        base_demand_ml_per_day=2.60,
        rated_flow_m3h=280.0,
        profile="commercial",
    ),
    ZoneConfig(
        id="Z6",
        name="Industrial Estate",
        population=4000,
        type="Industrial",
        priority=3,
        source_id="R2",
        pipe_condition="Fair",
        base_demand_ml_per_day=3.10,
        rated_flow_m3h=220.0,
        profile="industrial",
    ),
)

ZONE_MAP: dict[str, ZoneConfig] = {z.id: z for z in ZONES}
SOURCE_MAP: dict[str, SourceConfig] = {s.id: s for s in SOURCES}
