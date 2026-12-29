"""Seed and reset the SQLite database with deterministic simulated data."""

import logging

from sqlalchemy import delete
from sqlalchemy.engine import Engine
from sqlmodel import Session, select

from app.core.clock import DEFAULT_START_TS, get_clock
from app.core.config import get_settings
from app.core.database import get_engine, init_db
from app.models.tables import (
    Alert,
    Allocation,
    Audit,
    Forecast,
    Inflow,
    Plan,
    Reading,
    Source,
    Task,
    TruthFault,
    Weather,
    Zone,
)
from app.sim.city import HISTORY_DAYS, SOURCES, ZONES
from app.sim.generator import generate_city_history

logger = logging.getLogger("neer.seed")


def seed_database(
    engine: Engine | None = None,
    seed: int | None = None,
    days: int = HISTORY_DAYS,
    force: bool = False,
) -> dict[str, int]:
    """Populate the database if empty (or wipe and re-seed when force=True)."""
    target_engine = engine or get_engine()
    init_db(target_engine)
    sim_seed = get_settings().sim_seed if seed is None else seed

    with Session(target_engine) as session:
        existing_zone = session.exec(select(Zone).limit(1)).first()
        if existing_zone is not None and not force:
            return {"seeded": 0}

        if force:
            for model in (
                Task,
                Allocation,
                Plan,
                Alert,
                Forecast,
                Audit,
                TruthFault,
                Reading,
                Inflow,
                Weather,
                Zone,
                Source,
            ):
                session.exec(delete(model))
            session.commit()

        dataset = generate_city_history(seed=sim_seed, days=days, end_ts=DEFAULT_START_TS)

        for src in SOURCES:
            session.add(
                Source(
                    id=src.id,
                    name=src.name,
                    capacity_ml=src.capacity_ml,
                    dead_ml=src.dead_ml,
                    level_ml=src.start_level_ml,
                    plant_capacity_ml_per_day=src.plant_capacity_ml_per_day,
                )
            )
        session.flush()

        for z in ZONES:
            session.add(
                Zone(
                    id=z.id,
                    name=z.name,
                    population=z.population,
                    type=z.type,
                    priority=z.priority,
                    source_id=z.source_id,
                    min_lpcd=z.min_lpcd,
                    pipe_condition=z.pipe_condition,
                    rated_flow_m3h=z.rated_flow_m3h,
                )
            )
        session.flush()

        session.bulk_insert_mappings(Weather, dataset.weather_rows)
        session.bulk_insert_mappings(Inflow, dataset.inflow_rows)
        session.bulk_insert_mappings(Reading, dataset.reading_rows)
        session.bulk_insert_mappings(TruthFault, dataset.truth_faults)

        session.add(
            Audit(
                ts=DEFAULT_START_TS,
                actor="system",
                action="seed_database",
                object="city",
                after_json=f'{{"seed": {sim_seed}, "days": {days}}}',
            )
        )
        session.commit()

    get_clock().reset(DEFAULT_START_TS)
    counts = {
        "seeded": 1,
        "zones": len(ZONES),
        "sources": len(SOURCES),
        "weather": len(dataset.weather_rows),
        "inflow": len(dataset.inflow_rows),
        "readings": len(dataset.reading_rows),
        "truth_faults": len(dataset.truth_faults),
    }
    logger.info("Seeded database: %s", counts)
    return counts
