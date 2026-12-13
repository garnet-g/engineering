import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { SessionData } from "@/lib/auth/session";

/** An error a route handler turns into a plain response with this status. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message = `HTTP ${status}`,
  ) {
    super(message);
    this.name = "HttpError";
  }
}

/** Hosts besides our own that may post to us: env ALLOWED_ORIGINS (comma separated hosts), empty by default. */
export function allowedOrigins(): string[] {
  return (process.env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

/** The host the browser addressed (a proxy's x-forwarded-host first, as Next's own action check does). */
function requestHost(h: Headers): string | null {
  return (h.get("x-forwarded-host") ?? h.get("host"))?.split(",")[0]?.trim().toLowerCase() || null;
}

/** True when the request's Origin header names this site (or an ALLOWED_ORIGINS host). A missing Origin is false. */
export function isSameOrigin(req: { headers: Headers }): boolean {
  const origin = req.headers.get("origin");
  const host = requestHost(req.headers);
  if (!origin || !host) return false;
  let originHost: string;
  try {
    const u = new URL(origin);
    if (u.protocol !== "http:" && u.protocol !== "https:") return false;
    originHost = u.host.toLowerCase();
  } catch {
    return false;
  }
  return originHost === host || allowedOrigins().includes(originHost);
}

/** Non-action POST route handlers: the Origin must be this site. Throws HttpError(403). */
export function assertSameOrigin(req: Request): void {
  if (!isSameOrigin(req)) throw new HttpError(403, "Cross-origin request refused");
}

/**
 * Non-action POST route handlers: header `x-csrf-token` must equal the session's `csrf` (served in
 * `<meta name="csrf-token">`). No token in the session (expired, anonymous) always fails. Throws HttpError(403).
 */
export function assertCsrf(req: Request, session: Pick<SessionData, "csrf">): void {
  const expected = session.csrf;
  const given = req.headers.get("x-csrf-token");
  if (!expected || !given) throw new HttpError(403, "Missing CSRF token");
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(403, "Wrong CSRF token");
}
