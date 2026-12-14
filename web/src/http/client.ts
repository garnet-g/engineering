import "server-only";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`API request failed with status ${status}`);
    this.name = "ApiError";
  }
}

/** The backend did not answer (headers and body) within `timeoutMs`; the request was aborted. */
export class ApiTimeoutError extends Error {
  constructor(
    readonly path: string,
    readonly timeoutMs: number,
  ) {
    super(`API request ${path} timed out after ${timeoutMs} ms`);
    this.name = "ApiTimeoutError";
  }
}

/** Default time a backend call may take before it is aborted. */
export const API_TIMEOUT_MS = 8000;

export type ApiInit = {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  token?: string;
  baseUrl?: string;
  /** Abort after this many ms (default API_TIMEOUT_MS), covering the response body too. */
  timeoutMs?: number;
  /** Extra request headers (e.g. X-Forwarded-For). Accept, Content-Type and Authorization are set here. */
  headers?: Record<string, string>;
};

/**
 * JSON call to the backend. Never cached. Non-2xx throws ApiError(status, parsed body); no answer
 * within the timeout throws ApiTimeoutError.
 */
export async function apiFetch<T>(path: string, init: ApiInit = {}): Promise<T> {
  const base = init.baseUrl ?? process.env.API_BASE_URL;
  if (!base) throw new Error("API_BASE_URL is required when SERVICES=http");
  const headers: Record<string, string> = { ...init.headers, Accept: "application/json" };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  const timeoutMs = init.timeoutMs ?? API_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new ApiTimeoutError(path, timeoutMs)), timeoutMs);
  let res: Response;
  let text: string;
  try {
    res = await fetch(base.replace(/\/+$/, "") + path, {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      cache: "no-store",
      signal: controller.signal,
    });
    text = await res.text();
  } catch (e) {
    if (controller.signal.aborted) throw new ApiTimeoutError(path, timeoutMs);
    throw e;
  } finally {
    clearTimeout(timer);
  }
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = text;
    }
  }
  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}
