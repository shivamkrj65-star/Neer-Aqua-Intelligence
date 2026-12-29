"""Data cleaning service for raw hourly flow readings (SPEC.md section 8.1).

Never mutates raw database rows; computes cleaned values and quality flags.
"""

from dataclasses import dataclass
from datetime import datetime
from typing import Optional

import numpy as np


@dataclass(frozen=True)
class RawReading:
    ts: datetime
    flow_m3h: Optional[float]
    pressure_bar: Optional[float]
    quality: str = "ok"


@dataclass(frozen=True)
class CleanedReading:
    ts: datetime
    raw_flow_m3h: Optional[float]
    clean_flow_m3h: Optional[float]
    pressure_bar: Optional[float]
    quality: str  # ok | missing | suspect
    interpolated: bool = False
    reason: Optional[str] = None


def clean_readings(
    readings: list[RawReading],
    stuck_hours_threshold: int = 6,
    max_interpolate_gap_hours: int = 3,
) -> list[CleanedReading]:
    """Apply quality checks and short-gap interpolation without altering raw input."""
    if not readings:
        return []

    n = len(readings)
    qualities: list[str] = []
    reasons: list[Optional[str]] = [None] * n
    clean_flows: list[Optional[float]] = []

    for r in readings:
        if r.flow_m3h is None or r.quality == "missing":
            qualities.append("missing")
            clean_flows.append(None)
        elif r.flow_m3h < 0:
            qualities.append("suspect")
            reasons[len(qualities) - 1] = "negative_flow"
            clean_flows.append(None)
        else:
            qualities.append("ok")
            clean_flows.append(float(r.flow_m3h))

    # Flag stuck sensor: identical non-null flow for >= stuck_hours_threshold consecutive hours
    i = 0
    while i < n:
        val = readings[i].flow_m3h
        if val is None or qualities[i] != "ok":
            i += 1
            continue
        j = i + 1
        while (
            j < n
            and readings[j].flow_m3h is not None
            and qualities[j] == "ok"
            and readings[j].flow_m3h == val
        ):
            j += 1
        run_len = j - i
        if run_len >= stuck_hours_threshold:
            for k in range(i, j):
                qualities[k] = "suspect"
                clean_flows[k] = None
                reasons[k] = f"stuck_sensor_{run_len}h"
        i = j

    # Interpolate missing gaps up to max_interpolate_gap_hours; leave longer gaps missing
    interpolated = [False] * n
    i = 0
    while i < n:
        if qualities[i] != "missing":
            i += 1
            continue
        j = i
        while j < n and qualities[j] == "missing":
            j += 1
        gap_len = j - i
        left_val = clean_flows[i - 1] if i > 0 and qualities[i - 1] == "ok" else None
        right_val = clean_flows[j] if j < n and qualities[j] == "ok" else None

        if gap_len <= max_interpolate_gap_hours and left_val is not None and right_val is not None:
            step_vals = np.linspace(left_val, right_val, gap_len + 2)[1:-1]
            for offset, interp_val in enumerate(step_vals):
                idx = i + offset
                clean_flows[idx] = round(float(interp_val), 2)
                interpolated[idx] = True
                reasons[idx] = f"interpolated_gap_{gap_len}h"
        else:
            for idx in range(i, j):
                reasons[idx] = f"missing_gap_{gap_len}h"
        i = j

    return [
        CleanedReading(
            ts=readings[idx].ts,
            raw_flow_m3h=readings[idx].flow_m3h,
            clean_flow_m3h=clean_flows[idx],
            pressure_bar=readings[idx].pressure_bar,
            quality=qualities[idx],
            interpolated=interpolated[idx],
            reason=reasons[idx],
        )
        for idx in range(n)
    ]


def is_zone_unreliable(cleaned: list[CleanedReading], threshold_ratio: float = 0.20) -> tuple[bool, float]:
    """Return (is_unreliable, suspect_ratio) for the given slice (e.g. today's 24h)."""
    if not cleaned:
        return False, 0.0
    suspect_count = sum(1 for r in cleaned if r.quality == "suspect")
    ratio = suspect_count / len(cleaned)
    return ratio > threshold_ratio, round(ratio, 4)
