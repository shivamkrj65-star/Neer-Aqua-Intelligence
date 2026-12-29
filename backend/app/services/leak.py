"""Leak and burst detection from Minimum Night Flow (SPEC.md section 8.4)."""

from dataclasses import dataclass
from datetime import date, datetime
from typing import Optional

import numpy as np

from app.services.cleaning import CleanedReading


@dataclass(frozen=True)
class NightMNFPoint:
    date: date
    mnf_m3h: float
    baseline_m3h: float
    threshold_m3h: float
    triggered: bool
    is_weekend: bool


@dataclass(frozen=True)
class DetectedAlert:
    kind: str  # leak | burst
    zone_id: str
    severity: str  # critical | watch
    opened_at: datetime
    evidence: dict


@dataclass(frozen=True)
class DetectionScore:
    true_positives: int
    false_positives: int
    false_negatives: int
    precision: float
    recall: float
    mean_hours_to_detect: Optional[float]


def _mad(values: list[float], median_val: float) -> float:
    return float(np.median([abs(v - median_val) for v in values]))


def compute_night_mnf_series(
    zone_id: str,
    cleaned: list[CleanedReading],
    is_industrial: bool = False,
    baseline_nights: int = 28,
    mad_multiplier: float = 3.0,
) -> tuple[list[NightMNFPoint], list[DetectedAlert]]:
    """Compute MNF (01:00–05:00) per night and flag 3-consecutive-night leaks."""
    by_date: dict[date, list[float]] = {}
    for r in cleaned:
        if 1 <= r.ts.hour <= 5 and r.quality == "ok" and r.clean_flow_m3h is not None:
            d = r.ts.date()
            by_date.setdefault(d, []).append(r.clean_flow_m3h)

    dates = sorted(by_date.keys())
    raw_mnfs = [float(min(by_date[d])) for d in dates]
    weekends = [d.weekday() >= 5 for d in dates]

    points: list[NightMNFPoint] = []
    alerts: list[DetectedAlert] = []
    consec_triggered: list[NightMNFPoint] = []
    leak_open = False

    for i, d in enumerate(dates):
        curr = raw_mnfs[i]
        curr_we = weekends[i]

        # Collect up to `baseline_nights` previous clean nights (shift/day-type aware for industrial)
        prev_vals: list[float] = []
        for j in range(i - 1, -1, -1):
            if is_industrial and weekends[j] != curr_we:
                continue
            prev_vals.append(raw_mnfs[j])
            if len(prev_vals) >= baseline_nights:
                break

        if len(prev_vals) < 7:
            points.append(
                NightMNFPoint(
                    date=d,
                    mnf_m3h=round(curr, 2),
                    baseline_m3h=round(curr, 2),
                    threshold_m3h=round(curr * 1.15, 2),
                    triggered=False,
                    is_weekend=curr_we,
                )
            )
            continue

        baseline = float(np.median(prev_vals))
        mad = _mad(prev_vals, baseline)
        spread = max(mad, 0.05 * baseline)
        threshold = baseline + mad_multiplier * spread
        triggered = curr > threshold

        pt = NightMNFPoint(
            date=d,
            mnf_m3h=round(curr, 2),
            baseline_m3h=round(baseline, 2),
            threshold_m3h=round(threshold, 2),
            triggered=triggered,
            is_weekend=curr_we,
        )
        points.append(pt)

        if triggered:
            consec_triggered.append(pt)
            if len(consec_triggered) >= 3 and not leak_open:
                est_loss_ml_per_day = max(0.0, curr - baseline) * 24.0 / 1000.0
                alerts.append(
                    DetectedAlert(
                        kind="leak",
                        zone_id=zone_id,
                        severity="watch",
                        opened_at=datetime(d.year, d.month, d.day, 5, 0, 0),
                        evidence={
                            "method": "mnf_3_night_mad",
                            "baseline_m3h": round(baseline, 2),
                            "threshold_m3h": round(threshold, 2),
                            "spread_m3h": round(spread, 2),
                            "estimated_loss_ml_per_day": round(est_loss_ml_per_day, 3),
                            "nights": [
                                {"date": p.date.isoformat(), "mnf_m3h": p.mnf_m3h}
                                for p in consec_triggered[-3:]
                            ],
                        },
                    )
                )
                leak_open = True
        else:
            consec_triggered.clear()
            leak_open = False

    return points, alerts


def detect_bursts(
    zone_id: str,
    cleaned: list[CleanedReading],
    flow_ratio_threshold: float = 1.8,
    pressure_drop_threshold: float = 0.20,
) -> list[DetectedAlert]:
    """Flag immediate burst when flow > 1.8x expected and pressure down >= 20%."""
    ok_rows = [r for r in cleaned if r.quality == "ok" and r.clean_flow_m3h is not None and r.pressure_bar is not None]
    if not ok_rows:
        return []

    # Expected flow and pressure by hour of day (median across history)
    flow_by_hour: dict[int, list[float]] = {h: [] for h in range(24)}
    press_by_hour: dict[int, list[float]] = {h: [] for h in range(24)}
    for r in ok_rows:
        flow_by_hour[r.ts.hour].append(r.clean_flow_m3h)
        press_by_hour[r.ts.hour].append(r.pressure_bar)

    exp_flow = {h: float(np.median(v)) for h, v in flow_by_hour.items() if v}
    exp_press = {h: float(np.median(v)) for h, v in press_by_hour.items() if v}

    alerts: list[DetectedAlert] = []
    in_burst = False
    for r in ok_rows:
        ef = exp_flow.get(r.ts.hour, 0.0)
        ep = exp_press.get(r.ts.hour, 0.0)
        if ef <= 0 or ep <= 0:
            continue
        flow_ratio = r.clean_flow_m3h / ef
        pressure_drop = (ep - r.pressure_bar) / ep

        if flow_ratio >= flow_ratio_threshold and pressure_drop >= pressure_drop_threshold:
            if not in_burst:
                alerts.append(
                    DetectedAlert(
                        kind="burst",
                        zone_id=zone_id,
                        severity="critical",
                        opened_at=r.ts,
                        evidence={
                            "method": "flow_spike_pressure_drop",
                            "flow_m3h": round(r.clean_flow_m3h, 2),
                            "expected_flow_m3h": round(ef, 2),
                            "flow_ratio": round(flow_ratio, 2),
                            "pressure_bar": round(r.pressure_bar, 2),
                            "expected_pressure_bar": round(ep, 2),
                            "pressure_drop_pct": round(pressure_drop * 100.0, 1),
                        },
                    )
                )
                in_burst = True
        else:
            in_burst = False

    return alerts


def score_detection_against_truth(
    detected: list[DetectedAlert],
    truth_faults: list[dict],
) -> DetectionScore:
    """Compute precision, recall, and mean hours-to-detect vs hidden truth table."""
    relevant_truth = [f for f in truth_faults if f["kind"] in ("slow_leak", "burst")]
    kind_map = {"slow_leak": "leak", "burst": "burst"}

    matched_truth: set[int] = set()
    matched_det: set[int] = set()
    delays_hours: list[float] = []

    for d_idx, alert in enumerate(detected):
        for t_idx, truth in enumerate(relevant_truth):
            if t_idx in matched_truth:
                continue
            expected_kind = kind_map.get(truth["kind"])
            if alert.zone_id == truth["zone_id"] and alert.kind == expected_kind:
                start_ts: datetime = truth["start_ts"]
                end_ts: datetime = truth["end_ts"]
                if start_ts <= alert.opened_at <= end_ts:
                    matched_truth.add(t_idx)
                    matched_det.add(d_idx)
                    delays_hours.append((alert.opened_at - start_ts).total_seconds() / 3600.0)
                    break

    tp = len(matched_truth)
    fp = len(detected) - len(matched_det)
    fn = len(relevant_truth) - tp
    precision = round(tp / (tp + fp), 3) if (tp + fp) > 0 else 1.0
    recall = round(tp / (tp + fn), 3) if (tp + fn) > 0 else 1.0
    mean_delay = round(float(np.mean(delays_hours)), 1) if delays_hours else None

    return DetectionScore(
        true_positives=tp,
        false_positives=fp,
        false_negatives=fn,
        precision=precision,
        recall=recall,
        mean_hours_to_detect=mean_delay,
    )
