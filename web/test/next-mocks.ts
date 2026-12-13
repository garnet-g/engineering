import { vi } from "vitest";

// Server-only guards throw outside the react-server condition; make them no-ops under Vitest.
vi.mock("server-only", () => ({}));

let cookieJar: Record<string, string> = {};

/** Replace the cookies seen by `next/headers` in the current test. */
export function setMockCookies(jar: Record<string, string>): void {
  cookieJar = { ...jar };
}

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name in cookieJar ? { name, value: cookieJar[name]! } : undefined),
    has: (name: string) => name in cookieJar,
    getAll: () => Object.entries(cookieJar).map(([name, value]) => ({ name, value })),
  }),
  headers: async () => new Headers(),
}));
