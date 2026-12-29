"""FastAPI application entry point for Neer."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging

logger = configure_logging()
settings = get_settings()

app = FastAPI(
    title="Neer API",
    version="0.1.0",
    description="Smart water management system (simulated city data).",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

register_exception_handlers(app)


@app.get("/api/health", tags=["system"])
def health_check() -> dict[str, str | bool]:
    """Return service status and data mode."""
    logger.debug("Health check called")
    return {
        "status": "ok",
        "service": "neer-api",
        "version": "0.1.0",
        "simulated_data": True,
        "phase": "0",
    }
