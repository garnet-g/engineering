import { vi } from "vitest";

// Server-only guards throw outside the react-server condition; make them no-ops under Vitest.
vi.mock("server-only", () => ({}));

export type SetCookieCall = { name: string; value: string; options: Record<string, unknown> };

let cookieJar: Record<string, string> = {};
let setCalls: SetCookieCall[] = [];
let headerJar: Record<string, string> = {};

/** Replace the cookies seen by `next/headers` in the current test. */
export function setMockCookies(jar: Record<string, string>): void {
  cookieJar = { ...jar };
  setCalls = [];
}

/** The cookies as they are now (after any `cookies().set` / `delete` in the code under test). */
export function mockCookies(): Record<string, string> {
  return { ...cookieJar };
}

/** Every `cookies().set(...)` call since the last `setMockCookies`, with its options. */
export function cookieSets(): SetCookieCall[] {
  return [...setCalls];
}

/** Replace the request headers seen by `next/headers` in the current test (names are lower-cased). */
export function setMockHeaders(h: Record<string, string>): void {
  headerJar = Object.fromEntries(Object.entries(h).map(([k, v]) => [k.toLowerCase(), v]));
}

function setCookie(name: string | { name: string; value: string }, value?: string, options: Record<string, unknown> = {}) {
  const n = typeof name === "string" ? name : name.name;
  const v = typeof name === "string" ? (value ?? "") : name.value;
  setCalls.push({ name: n, value: v, options });
  const maxAge = options.maxAge;
  const expires = options.expires;
  const expired = (typeof maxAge === "number" && maxAge <= 0) || (expires instanceof Date && expires.getTime() <= Date.now());
  if (expired) delete cookieJar[n];
  else cookieJar[n] = v;
}

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name in cookieJar ? { name, value: cookieJar[name]! } : undefined),
    has: (name: string) => name in cookieJar,
    getAll: () => Object.entries(cookieJar).map(([name, value]) => ({ name, value })),
    set: setCookie,
    delete: (name: string) => setCookie(name, "", { maxAge: 0 }),
  }),
  headers: async () => new Headers(headerJar),
}));

/** Where a Next `redirect()` was going, or null when `fn` did not redirect. Other errors propagate. */
export async function redirectTarget(fn: () => Promise<unknown>): Promise<string | null> {
  try {
    await fn();
    return null;
  } catch (e) {
    const digest = (e as { digest?: unknown }).digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_REDIRECT;")) return digest.split(";")[2] ?? null;
    throw e;
  }
}

/** True when `fn` called Next's `notFound()`. */
export async function isNotFound(fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await fn();
    return false;
  } catch (e) {
    const digest = (e as { digest?: unknown }).digest;
    if (typeof digest === "string" && digest.startsWith("NEXT_HTTP_ERROR_FALLBACK;404")) return true;
    throw e;
  }
}
