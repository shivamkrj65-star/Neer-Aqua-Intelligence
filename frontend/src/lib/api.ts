/** Typed API client for Neer. */
import type {
  AccuracyResponse,
  AlertItem,
  AuditEvent,
  ClockState,
  ForecastResponse,
  NightFlowPoint,
  OverviewResponse,
  PlanResponse,
  ReadingPoint,
  TaskItem,
} from './types';

export interface ApiErrorShape {
  code: string;
  message: string;
  how_to_fix: string;
}

export interface HealthResponse {
  status: string;
  service: string;
  version: string;
  simulated_data: boolean;
  phase: string;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? '').replace(/\/+$/, '');

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    let errorBody: ApiErrorShape | null = null;
    try {
      errorBody = (await response.json()) as ApiErrorShape;
    } catch {
      // fall through
    }
    const err = new Error(errorBody?.message ?? `Request failed with status ${response.status}`);
    (err as Error & { apiError?: ApiErrorShape }).apiError = errorBody ?? {
      code: `HTTP_${response.status}`,
      message: `Request failed with status ${response.status}.`,
      how_to_fix: 'Verify the backend server is running and try again.',
    };
    throw err;
  }
  return (await response.json()) as T;
}

export const apiGet = <T>(path: string) => requestJson<T>(path);
export const apiPost = <T>(path: string, body?: unknown) =>
  requestJson<T>(path, { method: 'POST', body: body !== undefined ? JSON.stringify(body) : undefined });
export const apiPatch = <T>(path: string, body: unknown) =>
  requestJson<T>(path, { method: 'PATCH', body: JSON.stringify(body) });

export const fetchHealth = () => apiGet<HealthResponse>('/api/health');
export const fetchOverview = () => apiGet<OverviewResponse>('/api/overview');
export const fetchZoneReadings = (zoneId: string) =>
  apiGet<{ zone_id: string; count: number; readings: ReadingPoint[] }>(`/api/zones/${zoneId}/readings`);
export const fetchForecast = (zoneId: string) =>
  apiGet<ForecastResponse>(`/api/forecast?zone_id=${encodeURIComponent(zoneId)}`);
export const fetchNightFlow = (zoneId: string) =>
  apiGet<{ zone_id: string; nights: NightFlowPoint[] }>(`/api/zones/${zoneId}/night-flow`);
export const fetchAlerts = (status?: string) =>
  apiGet<{ count: number; alerts: AlertItem[] }>(`/api/alerts${status ? `?status=${encodeURIComponent(status)}` : ''}`);
export const dispatchAlert = (alertId: number, assignee = 'Field Crew A') =>
  apiPost<{ task_id: number }>(`/api/alerts/${alertId}/dispatch`, { assignee });

export const createPlan = (planning_horizon_days = 14, min_lpcd = 70) =>
  apiPost<PlanResponse>('/api/plans', { planning_horizon_days, min_lpcd });
export const fetchPlan = (planId: number) => apiGet<PlanResponse>(`/api/plans/${planId}`);
export const editPlanAllocation = (planId: number, zoneId: string, allocated_ml: number, note?: string) =>
  apiPatch<PlanResponse>(`/api/plans/${planId}/allocations/${zoneId}`, { allocated_ml, note });
export const approvePlan = (planId: number, actor = 'operator', note?: string) =>
  apiPost<PlanResponse>(`/api/plans/${planId}/approve`, { actor, note });
export const rejectPlan = (planId: number, note: string, actor = 'operator') =>
  apiPost<PlanResponse>(`/api/plans/${planId}/reject`, { actor, note });

export const controlClock = (action: 'play' | 'pause' | 'step' | 'reset', days = 1) =>
  apiPost<ClockState>('/api/clock', { action, days });
export const runScenario = (name: string) =>
  apiPost<{ scenario: string; summary: string }>(`/api/scenarios/${encodeURIComponent(name)}`);

export const fetchTasks = () => apiGet<{ count: number; tasks: TaskItem[] }>('/api/tasks');
export const updateTask = (taskId: number, payload: { status: string; finding?: string; photo_path?: string }) =>
  apiPatch<TaskItem>(`/api/tasks/${taskId}`, payload);

export const fetchAudit = () => apiGet<{ count: number; events: AuditEvent[] }>('/api/audit');
export const fetchAccuracy = () => apiGet<AccuracyResponse>('/api/accuracy');
