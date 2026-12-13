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

export type ApiInit = { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown; token?: string; baseUrl?: string };

/** JSON call to the backend. Never cached. Non-2xx throws ApiError(status, parsed body). */
export async function apiFetch<T>(path: string, init: ApiInit = {}): Promise<T> {
  const base = init.baseUrl ?? process.env.API_BASE_URL;
  if (!base) throw new Error("API_BASE_URL is required when SERVICES=http");
  const headers: Record<string, string> = { Accept: "application/json" };
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  const res = await fetch(base.replace(/\/+$/, "") + path, {
    method: init.method ?? "GET",
    headers,
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  const text = await res.text();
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
