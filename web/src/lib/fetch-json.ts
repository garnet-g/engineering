import { safeNext } from "@/lib/auth/safe-next";

/** A non-2xx answer to fetchJson. `body` is the parsed JSON, or null. */
export class FetchJsonError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
  ) {
    super(`Request failed with status ${status}`);
    this.name = "FetchJsonError";
  }
}

/**
 * Client JSON fetch for polling and upload signing. Same-origin credentials, JSON accepted.
 * A 401 means the session ended: the page navigates to the `login` URL from the body (built by the
 * server with `next` set to this page), after passing it through safeNext (fallback `/login`), and
 * the promise rejects. Other non-2xx answers reject with FetchJsonError.
 */
export async function fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (!headers.has("accept")) headers.set("accept", "application/json");
  const res = await fetch(url, { ...init, headers, credentials: "same-origin" });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (res.status === 401) {
    const login = body && typeof body === "object" ? (body as { login?: unknown }).login : undefined;
    window.location.assign(safeNext(login, "/login"));
    throw new FetchJsonError(401, body);
  }
  if (!res.ok) throw new FetchJsonError(res.status, body);
  return body as T;
}
