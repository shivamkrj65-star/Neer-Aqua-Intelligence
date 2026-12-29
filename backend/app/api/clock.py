"""Demo clock API endpoint (POST /api/clock)."""

from fastapi import APIRouter, Depends, HTTPException
from sqlmodel import Session

from app.core.clock import get_clock
from app.core.database import get_session
from app.models.tables import Audit
from app.schemas.phase1 import ClockActionRequest, ClockResponse
from app.sim.seed import seed_database

router = APIRouter(prefix="/api", tags=["clock"])


@router.get("/clock", response_model=ClockResponse)
def read_clock() -> ClockResponse:
    snap = get_clock().snapshot()
    return ClockResponse(
        now=snap.now,
        playing=snap.playing,
        speed_hours_per_sec=snap.speed_hours_per_sec,
    )


@router.post("/clock", response_model=ClockResponse)
def control_clock(
    payload: ClockActionRequest,
    session: Session = Depends(get_session),
) -> ClockResponse:
    clock = get_clock()
    before = clock.snapshot()

    if payload.action == "play":
        after = clock.play()
    elif payload.action == "pause":
        after = clock.pause()
    elif payload.action == "step":
        after = clock.step(hours=payload.days * 24)
    elif payload.action == "reset":
        seed_database(engine=session.get_bind(), force=True)
        after = clock.snapshot()
    else:
        raise HTTPException(
            status_code=400,
            detail={
                "code": "INVALID_CLOCK_ACTION",
                "message": f"Unsupported clock action: {payload.action}.",
                "how_to_fix": "Use one of: play, pause, step, reset.",
            },
        )

    session.add(
        Audit(
            ts=after.now,
            actor="operator",
            action=f"clock_{payload.action}",
            object="clock",
            before_json=f'{{"now": "{before.now.isoformat()}", "playing": {str(before.playing).lower()}}}',
            after_json=f'{{"now": "{after.now.isoformat()}", "playing": {str(after.playing).lower()}}}',
        )
    )
    session.commit()

    return ClockResponse(
        now=after.now,
        playing=after.playing,
        speed_hours_per_sec=after.speed_hours_per_sec,
    )
