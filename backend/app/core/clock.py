"""Single deterministic simulation clock for Neer (SPEC.md section 6.4).

Rule: 1 real second = 1 simulated hour when playing.
All services must read current simulated time from this Clock object.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
import threading
import time

DEFAULT_START_TS = datetime(2026, 6, 30, 8, 0, 0)


@dataclass(frozen=True)
class ClockSnapshot:
    now: datetime
    playing: bool
    speed_hours_per_sec: float = 1.0

    def to_dict(self) -> dict[str, str | bool | float]:
        return {
            "now": self.now.isoformat(),
            "playing": self.playing,
            "speed_hours_per_sec": self.speed_hours_per_sec,
        }


class SimClock:
    """Thread-safe simulation clock with play, pause, step, and reset."""

    def __init__(self, start_ts: datetime = DEFAULT_START_TS) -> None:
        self._lock = threading.Lock()
        self._start_ts = start_ts
        self._base_sim_ts = start_ts
        self._base_monotonic: float | None = None
        self._playing = False
        self._speed_hours_per_sec = 1.0

    def _compute_now_unlocked(self) -> datetime:
        if not self._playing or self._base_monotonic is None:
            return self._base_sim_ts
        elapsed_sec = max(0.0, time.monotonic() - self._base_monotonic)
        whole_hours = int(elapsed_sec * self._speed_hours_per_sec)
        return self._base_sim_ts + timedelta(hours=whole_hours)

    def now(self) -> datetime:
        with self._lock:
            return self._compute_now_unlocked()

    def snapshot(self) -> ClockSnapshot:
        with self._lock:
            return ClockSnapshot(
                now=self._compute_now_unlocked(),
                playing=self._playing,
                speed_hours_per_sec=self._speed_hours_per_sec,
            )

    def play(self) -> ClockSnapshot:
        with self._lock:
            if not self._playing:
                self._playing = True
                self._base_monotonic = time.monotonic()
            return ClockSnapshot(
                now=self._compute_now_unlocked(),
                playing=self._playing,
                speed_hours_per_sec=self._speed_hours_per_sec,
            )

    def pause(self) -> ClockSnapshot:
        with self._lock:
            if self._playing:
                self._base_sim_ts = self._compute_now_unlocked()
                self._playing = False
                self._base_monotonic = None
            return ClockSnapshot(
                now=self._base_sim_ts,
                playing=self._playing,
                speed_hours_per_sec=self._speed_hours_per_sec,
            )

    def step(self, hours: int = 24) -> ClockSnapshot:
        with self._lock:
            current = self._compute_now_unlocked()
            self._base_sim_ts = current + timedelta(hours=hours)
            if self._playing:
                self._base_monotonic = time.monotonic()
            return ClockSnapshot(
                now=self._base_sim_ts,
                playing=self._playing,
                speed_hours_per_sec=self._speed_hours_per_sec,
            )

    def reset(self, start_ts: datetime | None = None) -> ClockSnapshot:
        with self._lock:
            if start_ts is not None:
                self._start_ts = start_ts
            self._base_sim_ts = self._start_ts
            self._playing = False
            self._base_monotonic = None
            return ClockSnapshot(
                now=self._base_sim_ts,
                playing=self._playing,
                speed_hours_per_sec=self._speed_hours_per_sec,
            )


_global_clock = SimClock()


def get_clock() -> SimClock:
    """Return the singleton application simulation clock."""
    return _global_clock
