"""Fairness-first allocation engine, supply windows, and plain reasons (SPEC.md §8.5–§8.7)."""

from dataclasses import dataclass, field
import math
from typing import Optional

TANKER_LITRES = 10_000.0


@dataclass(frozen=True)
class ZoneDemandInput:
    zone_id: str
    name: str
    population: int
    zone_type: str  # Critical | Mixed | Residential | Commercial | Industrial
    priority: int  # 1 | 2 | 3
    source_id: str
    demand_ml: float
    rated_flow_m3h: float
    min_lpcd: float = 70.0
    suspected_leak_ml_per_day: float = 0.0


@dataclass(frozen=True)
class SourceSupplyInput:
    source_id: str
    name: str
    usable_ml: float
    expected_inflow_ml: float
    plant_capacity_ml_per_day: float
    days_of_cover: float


@dataclass(frozen=True)
class SupplyWindow:
    label: str  # Morning | Evening
    start_hour: str  # "06:00"
    end_hour: str  # "09:30"
    duration_hours: float
    volume_ml: float


@dataclass(frozen=True)
class ZoneAllocationResult:
    zone_id: str
    name: str
    priority: int
    source_id: str
    demand_ml: float
    floor_ml: float
    allocated_ml: float
    equal_cut_ml: float
    from_r2_valve_ml: float
    pct_of_demand: float
    lpcd_received: Optional[float]
    floor_met: bool
    deficit_ml: float
    tankers_suggested: int
    windows: list[SupplyWindow]
    reasons: list[str]


@dataclass(frozen=True)
class AllocationPlanResult:
    planning_horizon_days: int
    min_lpcd: float
    releasable_by_source: dict[str, float]
    drawn_by_source: dict[str, float]
    valve_r2_to_z3_ml: float
    total_demand_ml: float
    total_releasable_ml: float
    total_allocated_ml: float
    gap_ml: float
    restriction_needed: bool
    all_floors_met: bool
    total_deficit_ml: float
    total_tankers_suggested: int
    allocations: list[ZoneAllocationResult] = field(default_factory=list)


def compute_releasable_ml(
    source: SourceSupplyInput,
    planning_horizon_days: int = 14,
) -> float:
    """releasable = min(plant capacity, (usable storage + expected inflow) / planning_horizon_days)."""
    horizon = max(1, planning_horizon_days)
    sustainable = max(0.0, (source.usable_ml + max(0.0, source.expected_inflow_ml)) / horizon)
    return round(min(max(0.0, source.plant_capacity_ml_per_day), sustainable), 4)


def compute_floor_ml(zone: ZoneDemandInput, min_lpcd: float) -> float:
    """Residential/mixed floor: population * min_lpcd; non-residential: 60% of demand."""
    demand = max(0.0, zone.demand_ml)
    if zone.priority == 1:
        return demand
    ztype = zone.zone_type.lower()
    if "commercial" in ztype or "industrial" in ztype:
        return min(demand, 0.60 * demand)
    # Residential, Mixed, tail-end
    return min(demand, (zone.population * max(0.0, min_lpcd)) / 1_000_000.0)


def _share_proportionally(
    targets: list[ZoneDemandInput],
    current_alloc: dict[str, float],
    remaining: float,
) -> float:
    """Distribute `remaining` water among `targets` in proportion to unmet demand."""
    if remaining <= 1e-9 or not targets:
        return remaining
    unmet = {z.zone_id: max(0.0, z.demand_ml - current_alloc[z.zone_id]) for z in targets}
    total_unmet = sum(unmet.values())
    if total_unmet <= 1e-9:
        return remaining
    give_total = min(remaining, total_unmet)
    for z in targets:
        share = give_total * (unmet[z.zone_id] / total_unmet)
        current_alloc[z.zone_id] += share
    return remaining - give_total


def _format_hour(hours_float: float) -> str:
    mins_total = int(round(hours_float * 60)) % (24 * 60)
    hh = mins_total // 60
    mm = mins_total % 60
    return f"{hh:02d}:{mm:02d}"


def _build_windows_for_source(
    zones: list[ZoneDemandInput],
    alloc_by_zone: dict[str, float],
) -> dict[str, list[SupplyWindow]]:
    """Split each zone's volume 60/40 morning/evening and stagger per source."""
    windows: dict[str, list[SupplyWindow]] = {}
    morning_cursor = 6.0
    evening_cursor = 17.5
    ordered = sorted(zones, key=lambda z: (z.priority, z.zone_id))
    for z in ordered:
        vol = max(0.0, alloc_by_zone[z.zone_id])
        rate = max(10.0, z.rated_flow_m3h)
        total_h = (vol * 1000.0) / rate
        m_vol = vol * 0.60
        e_vol = vol * 0.40
        m_dur = max(0.0, min(6.0, total_h * 0.60))
        e_dur = max(0.0, min(5.0, total_h * 0.40))

        m_start = morning_cursor
        e_start = evening_cursor
        morning_cursor = min(11.0, morning_cursor + max(0.5, m_dur * 0.35))
        evening_cursor = min(21.5, evening_cursor + max(0.5, e_dur * 0.35))

        z_windows: list[SupplyWindow] = []
        if m_vol > 0.001:
            z_windows.append(
                SupplyWindow(
                    label="Morning",
                    start_hour=_format_hour(m_start),
                    end_hour=_format_hour(m_start + m_dur),
                    duration_hours=round(m_dur, 1),
                    volume_ml=round(m_vol, 3),
                )
            )
        if e_vol > 0.001:
            z_windows.append(
                SupplyWindow(
                    label="Evening",
                    start_hour=_format_hour(e_start),
                    end_hour=_format_hour(e_start + e_dur),
                    duration_hours=round(e_dur, 1),
                    volume_ml=round(e_vol, 3),
                )
            )
        windows[z.zone_id] = z_windows
    return windows


def compute_allocation_plan(
    zones: list[ZoneDemandInput],
    sources: dict[str, SourceSupplyInput],
    planning_horizon_days: int = 14,
    min_lpcd: float = 70.0,
    valve_r2_to_z3_limit_ml: float = 4.0,
) -> AllocationPlanResult:
    """Deterministic fairness-first allocation engine satisfying all §8.5 invariants."""
    releasable: dict[str, float] = {
        sid: compute_releasable_ml(src, planning_horizon_days) for sid, src in sources.items()
    }
    alloc: dict[str, float] = {z.zone_id: 0.0 for z in zones}
    floors: dict[str, float] = {z.zone_id: compute_floor_ml(z, min_lpcd) for z in zones}
    remaining: dict[str, float] = dict(releasable)
    valve_transfer = 0.0

    # Group zones by primary source
    by_source: dict[str, list[ZoneDemandInput]] = {}
    for z in sorted(zones, key=lambda item: (item.priority, item.zone_id)):
        by_source.setdefault(z.source_id, []).append(z)

    # Allocate within each source: P1 full -> Floors -> P2 proportional -> P3 proportional
    for sid, src_zones in by_source.items():
        rem = remaining.get(sid, 0.0)
        p1 = [z for z in src_zones if z.priority == 1]
        p2 = [z for z in src_zones if z.priority == 2]
        p3 = [z for z in src_zones if z.priority >= 3]

        # Step 2: Priority 1 full demand (capped at releasable if P1 > releasable)
        p1_demand = sum(max(0.0, z.demand_ml) for z in p1)
        if p1_demand > 0:
            ratio = min(1.0, rem / p1_demand)
            for z in p1:
                give = max(0.0, z.demand_ml) * ratio
                alloc[z.zone_id] += give
                rem -= give

        # Step 3: Floors for P2 and P3
        others = p2 + p3
        total_floors = sum(floors[z.zone_id] for z in others)
        if total_floors > 0 and rem > 0:
            floor_ratio = min(1.0, rem / total_floors)
            for z in others:
                give = floors[z.zone_id] * floor_ratio
                alloc[z.zone_id] += give
                rem -= give

        # Step 4: Remaining to P2 proportional to unmet demand
        rem = _share_proportionally(p2, alloc, rem)
        # Step 5: Remaining to P3 proportional to unmet demand
        rem = _share_proportionally(p3, alloc, rem)
        remaining[sid] = max(0.0, rem)

    # Step 6: Valve transfer from R2 to Z3 if Z3 still has unmet demand and R2 has surplus
    z3 = next((z for z in zones if z.zone_id == "Z3"), None)
    if z3 is not None and "R2" in remaining and remaining["R2"] > 1e-9:
        z3_unmet = max(0.0, z3.demand_ml - alloc["Z3"])
        transfer = min(valve_r2_to_z3_limit_ml, z3_unmet, remaining["R2"])
        if transfer > 1e-9:
            alloc["Z3"] += transfer
            remaining["R2"] -= transfer
            valve_transfer = transfer

    # Equal percentage cut baseline for comparison view
    total_demand = sum(max(0.0, z.demand_ml) for z in zones)
    total_releasable = sum(releasable.values())
    eq_ratio = min(1.0, total_releasable / total_demand) if total_demand > 0 else 1.0

    # Drawn accounting per source
    drawn: dict[str, float] = {sid: 0.0 for sid in sources}
    for z in zones:
        drawn[z.source_id] = drawn.get(z.source_id, 0.0) + alloc[z.zone_id]
    if valve_transfer > 0 and "R1" in drawn and "R2" in drawn:
        drawn["R1"] -= valve_transfer
        drawn["R2"] += valve_transfer

    # Build staggered supply windows per source
    windows_by_zone: dict[str, list[SupplyWindow]] = {}
    for sid, src_zones in by_source.items():
        windows_by_zone.update(_build_windows_for_source(src_zones, alloc))

    results: list[ZoneAllocationResult] = []
    restriction_needed = False
    all_floors_met = True
    total_deficit = 0.0
    total_tankers = 0

    for z in sorted(zones, key=lambda item: (item.priority, item.zone_id)):
        d_ml = max(0.0, z.demand_ml)
        f_ml = floors[z.zone_id]
        a_ml = max(0.0, min(d_ml, alloc[z.zone_id]))
        eq_ml = round(d_ml * eq_ratio, 3)
        pct = round((a_ml / d_ml) * 100.0, 1) if d_ml > 0 else 100.0
        cut_pct = max(0.0, round(100.0 - pct))
        deficit = max(0.0, f_ml - a_ml)
        floor_met = deficit <= 1e-3
        tankers = int(math.ceil((deficit * 1_000_000.0) / TANKER_LITRES)) if not floor_met else 0
        if not floor_met:
            all_floors_met = False
            total_deficit += deficit
            total_tankers += tankers
        if a_ml + 1e-3 < d_ml:
            restriction_needed = True

        src = sources.get(z.source_id)
        src_name = src.name if src else z.source_id
        cover = round(src.days_of_cover) if src else 0
        reasons: list[str] = []
        if z.priority == 1:
            if a_ml + 1e-3 >= d_ml:
                reasons.append("Gets 100% because it is a hospital.")
            else:
                reasons.append(f"Hospital capped at {pct:.0f}% because {src_name} cannot cover full demand.")
        elif a_ml + 1e-3 >= d_ml:
            reasons.append("No restriction needed.")
        else:
            reasons.append(f"Cut {cut_pct:.0f}%. {src_name} has {cover} days of cover.")
            if z.priority == 2 and floor_met:
                reasons.append(f"Protected at fairness floor ({min_lpcd:.0f} LPCD minimum).")
        if z.zone_id == "Z3" and valve_transfer > 0.01:
            reasons.append(f"Receives {valve_transfer:.2f} ML from East Tank Farm via transfer valve.")
        if z.suspected_leak_ml_per_day > 0.05:
            reasons.append(
                f"Fixing the suspected leak would return about {z.suspected_leak_ml_per_day:.2f} ML a day."
            )
        if not floor_met:
            reasons.append(
                f"Floor cannot be met. Deficit {deficit:.2f} ML ({tankers} tankers of 10,000 L suggested)."
            )

        lpcd_val = round((a_ml * 1_000_000.0) / z.population, 1) if z.population > 0 else None
        results.append(
            ZoneAllocationResult(
                zone_id=z.zone_id,
                name=z.name,
                priority=z.priority,
                source_id=z.source_id,
                demand_ml=round(d_ml, 3),
                floor_ml=round(f_ml, 3),
                allocated_ml=round(a_ml, 3),
                equal_cut_ml=eq_ml,
                from_r2_valve_ml=round(valve_transfer, 3) if z.zone_id == "Z3" else 0.0,
                pct_of_demand=pct,
                lpcd_received=lpcd_val,
                floor_met=floor_met,
                deficit_ml=round(deficit, 3),
                tankers_suggested=tankers,
                windows=windows_by_zone.get(z.zone_id, []),
                reasons=reasons,
            )
        )

    return AllocationPlanResult(
        planning_horizon_days=planning_horizon_days,
        min_lpcd=min_lpcd,
        releasable_by_source={k: round(v, 3) for k, v in releasable.items()},
        drawn_by_source={k: round(v, 3) for k, v in drawn.items()},
        valve_r2_to_z3_ml=round(valve_transfer, 3),
        total_demand_ml=round(total_demand, 3),
        total_releasable_ml=round(total_releasable, 3),
        total_allocated_ml=round(sum(r.allocated_ml for r in results), 3),
        gap_ml=round(max(0.0, total_demand - total_releasable), 3),
        restriction_needed=restriction_needed,
        all_floors_met=all_floors_met,
        total_deficit_ml=round(total_deficit, 3),
        total_tankers_suggested=total_tankers,
        allocations=results,
    )
