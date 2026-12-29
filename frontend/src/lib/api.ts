/** Minimal typed API client for Neer. */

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

const API_BASE = import.meta.env.VITE_API_BASE_URL ?? '';

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { Accept: 'application/json' },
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

export function fetchHealth(): Promise<HealthResponse> {
  return apiGet<HealthResponse>('/api/health');
}
