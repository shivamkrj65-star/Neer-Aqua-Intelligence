"""FastAPI application entry point for Neer."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.analytics import router as analytics_router
from app.api.clock import router as clock_router
from app.api.operations import router as operations_router
from app.api.plans import router as plans_router
from app.api.zones import router as zones_router
from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.sim.seed import seed_database

logger = configure_logging()
settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    seed_database()
    yield


app = FastAPI(
    title="Neer API",
    version="0.2.0",
    description="Smart water management system (simulated city data).",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)
app.include_router(clock_router)
app.include_router(zones_router)
app.include_router(analytics_router)
app.include_router(plans_router)
app.include_router(operations_router)


@app.get("/api/health", tags=["system"])
def health_check() -> dict[str, str | bool]:
    """Return service status and data mode."""
    logger.debug("Health check called")
    return {
        "status": "ok",
        "service": "neer-api",
        "version": "0.4.0",
        "simulated_data": True,
        "phase": "3",
    }
