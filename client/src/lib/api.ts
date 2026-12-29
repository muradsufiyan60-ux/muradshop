const API_BASE_URL = (import.meta.env.VITE_API_URL as string | undefined) || '/api';
const RUNTIME_DEMO_STORAGE_KEY = 'muradshop-runtime-demo';
export const IS_DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true';

export function isDemoModeActive(): boolean {
  if (IS_DEMO_MODE) return true;
  try {
    return (
      typeof window !== 'undefined' &&
      window.sessionStorage.getItem(RUNTIME_DEMO_STORAGE_KEY) === 'true'
    );
  } catch {
    return false;
  }
}

export function setRuntimeDemoMode(enabled: boolean): void {
  try {
    if (typeof window === 'undefined') return;
    if (enabled) {
      window.sessionStorage.setItem(RUNTIME_DEMO_STORAGE_KEY, 'true');
    } else {
      window.sessionStorage.removeItem(RUNTIME_DEMO_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access restrictions
  }
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, status: number, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface RequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
}

function buildUrl(path: string, params?: RequestOptions['params']): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = API_BASE_URL.endsWith('/') ? API_BASE_URL.slice(0, -1) : API_BASE_URL;
  const fullPath = `${base}${normalizedPath}`;

  if (!params) return fullPath;

  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      search.set(key, String(value));
    }
  }
  const queryString = search.toString();
  return queryString ? `${fullPath}?${queryString}` : fullPath;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<ApiResponse<T>> {
  const { body, params, headers, ...init } = options;

  if (isDemoModeActive()) {
    const { handleDemoRequest } = await import('./demoApi');
    return handleDemoRequest<T>(path, init.method || 'GET', body, params);
  }

  const url = buildUrl(path, params);

  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok || (payload && payload.success === false)) {
    const errObj = payload?.error;
    const fallbackMessage =
      response.status === 404
        ? 'API endpoint not found (404). Make sure the backend server or /api deployment is running.'
        : `Request failed with status ${response.status}`;
    throw new ApiError(
      errObj?.message || payload?.message || fallbackMessage,
      response.status,
      errObj?.code || 'REQUEST_FAILED',
      errObj?.details
    );
  }

  return payload as ApiResponse<T>;
}

export const api = {
  get: <T>(path: string, params?: RequestOptions['params']) =>
    apiRequest<T>(path, { method: 'GET', params }),
  post: <T>(path: string, body?: unknown) =>
    apiRequest<T>(path, { method: 'POST', body }),
  put: <T>(path: string, body?: unknown) =>
    apiRequest<T>(path, { method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown) =>
    apiRequest<T>(path, { method: 'PATCH', body }),
  delete: <T>(path: string, body?: unknown) =>
    apiRequest<T>(path, { method: 'DELETE', body }),
};
