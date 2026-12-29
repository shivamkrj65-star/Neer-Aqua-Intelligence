/** Shared TypeScript interfaces matching the FastAPI backend responses. */

export type Severity = 'critical' | 'watch' | 'normal';

export interface ClockState {
  now: string;
  playing: boolean;
  speed_hours_per_sec: number;
}

export interface ShortageDay {
  date: string;
  day_offset: number;
  probability: number;
  p10_usable_ml: number;
  p50_usable_ml: number;
  p90_usable_ml: number;
}

export interface SourceShortage {
  source_id: string;
  source_name: string;
  capacity_ml: number;
  dead_ml: number;
  level_ml: number;
  usable_ml: number;
  median_daily_demand_ml: number;
  expected_daily_inflow_ml: number;
  days_of_cover: number;
  shortage_threshold_ml: number;
  prob_within_7d: number;
  prob_within_14d: number;
  median_first_shortage_day: number | null;
  severity: Severity;
  days: ShortageDay[];
}

export interface OverviewZone {
  id: string;
  name: string;
  population: number;
  type: string;
  priority: number;
  source_id: string;
  pipe_condition: string;
  now_m3h: number | null;
  expected_m3h: number;
  diff_pct: number | null;
  status: Severity;
  open_alert_count: number;
}

export interface AlertItem {
  id: number;
  kind: string;
  zone_id: string;
  severity: Severity;
  status: string;
  opened_at: string;
  closed_at?: string | null;
  evidence: Record<string, unknown>;
}

export interface OverviewResponse {
  clock: ClockState;
  scenario: string;
  simulated_data: boolean;
  headline: string;
  headline_severity: Severity;
  sources: SourceShortage[];
  zones: OverviewZone[];
  needs_action: AlertItem[];
  latest_plan: { id: number; status: string; date: string } | null;
}

export interface ReadingPoint {
  ts: string;
  flow_m3h: number | null;
  pressure_bar: number | null;
  quality: string;
}

export interface ForecastResponse {
  zone_id: string;
  method: string;
  baseline_mape_pct: number;
  corrected_mape_pct: number;
  active_mape_pct: number;
  explanation: string;
  points: { target_date: string; p10_ml: number; p50_ml: number; p90_ml: number }[];
}

export interface NightFlowPoint {
  date: string;
  mnf_m3h: number;
  baseline_m3h: number;
  threshold_m3h: number;
  triggered: boolean;
  is_weekend: boolean;
}

export interface SupplyWindow {
  label: string;
  start_hour: string;
  end_hour: string;
  duration_hours: number;
  volume_ml: number;
}

export interface PlanAllocation {
  zone_id: string;
  name: string;
  priority: number;
  source_id: string;
  demand_ml: number;
  floor_ml: number;
  allocated_ml: number;
  equal_cut_ml: number;
  pct_of_demand: number;
  lpcd_received: number | null;
  floor_met: boolean;
  deficit_ml: number;
  windows: SupplyWindow[];
  reasons: string[];
}

export interface PlanResponse {
  id: number;
  date: string;
  status: 'draft' | 'approved' | 'rejected';
  created_at: string;
  decided_by: string | null;
  decided_at: string | null;
  note: string | null;
  releasable_by_source: Record<string, number>;
  total_releasable_ml: number;
  total_demand_ml: number;
  total_allocated_ml: number;
  gap_ml: number;
  all_floors_met: boolean;
  allocations: PlanAllocation[];
}

export interface TaskItem {
  id: number;
  alert_id: number;
  zone_id: string | null;
  zone_name: string | null;
  alert_kind: string | null;
  severity: Severity;
  evidence: Record<string, unknown>;
  assignee: string;
  status: 'open' | 'in_progress' | 'found_leak' | 'no_leak';
  finding: string | null;
  photo_path: string | null;
  updated_at: string;
}

export interface AuditEvent {
  id: number;
  ts: string;
  actor: string;
  action: string;
  object: string;
  before_json: string | null;
  after_json: string | null;
}

export interface AccuracyResponse {
  simulated_data: boolean;
  leak_detection: {
    true_positives: number;
    false_positives: number;
    false_negatives: number;
    precision: number;
    recall: number;
    mean_hours_to_detect: number | null;
  };
  forecast_backtest_30d: {
    zone_id: string;
    name: string;
    method: string;
    baseline_mape_pct: number;
    corrected_mape_pct: number;
    active_mape_pct: number;
  }[];
}
