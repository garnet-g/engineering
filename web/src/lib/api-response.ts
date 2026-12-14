import "server-only";
import { NextResponse } from "next/server";
import { headers } from "next/headers";
import { loginUrl, safeNext, sameSitePath } from "@/lib/auth/safe-next";

/** JSON for route handlers: never stored by any cache. */
export function json(body: unknown, status = 200, extra: Record<string, string> = {}): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store", ...extra } });
}

/**
 * 401 for a client fetch whose session has ended: `{ login }` is the login page with `next` set to
 * the page the request came from (its same-site Referer, through safeNext; "/" otherwise). fetchJson
 * navigates there.
 */
export async function loginRequired(): Promise<NextResponse> {
  const h = await headers();
  const from = sameSitePath(h.get("referer"), h.get("x-forwarded-host") ?? h.get("host"));
  return json({ login: loginUrl(safeNext(from, "/")) }, 401);
}
