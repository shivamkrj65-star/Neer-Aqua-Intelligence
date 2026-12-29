"""SQLite database engine and session management."""

from collections.abc import Generator

from sqlalchemy import event
from sqlalchemy.engine import Engine
from sqlmodel import Session, SQLModel, create_engine

from app.core.config import get_settings

_engine: Engine | None = None


def get_engine(database_url: str | None = None) -> Engine:
    """Return the SQLAlchemy engine, creating it on first use."""
    global _engine
    if database_url is not None:
        return _create_engine(database_url)
    if _engine is None:
        _engine = _create_engine(get_settings().database_url)
    return _engine


def _create_engine(url: str) -> Engine:
    connect_args = {"check_same_thread": False} if url.startswith("sqlite") else {}
    engine = create_engine(url, echo=False, connect_args=connect_args)
    if url.startswith("sqlite"):

        @event.listens_for(engine, "connect")
        def _set_sqlite_pragma(dbapi_connection, _connection_record) -> None:
            cursor = dbapi_connection.cursor()
            cursor.execute("PRAGMA foreign_keys=ON")
            cursor.close()

    return engine


def init_db(engine: Engine | None = None) -> None:
    """Create all database tables if they do not exist."""
    import app.models.tables  # noqa: F401

    target = engine or get_engine()
    SQLModel.metadata.create_all(target)


def get_session() -> Generator[Session, None, None]:
    """FastAPI dependency yielding a database session."""
    with Session(get_engine()) as session:
        yield session


def reset_engine(database_url: str | None = None) -> None:
    """Dispose the global engine (used by tests and reset flows)."""
    global _engine
    if _engine is not None:
        _engine.dispose()
    _engine = _create_engine(database_url or get_settings().database_url)
