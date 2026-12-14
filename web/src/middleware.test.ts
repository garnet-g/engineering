// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXPIRED_SLUG, SCENARIO_EXPIRED_SLUG } from "@/mock/fixtures/jobs";
import { MockJobService, jobsInStore, removedJobIds } from "@/mock/services/jobs";
import { getStore, resetStore } from "@/mock/store";
import { sealSession, sessionCookieFor } from "../test/session";
import { DEMO_ACCOUNTS } from "@/mock/fixtures/users";
import { usersInStore } from "@/mock/services/auth";
import { STATUS_TIMEOUT_MS, config, middleware } from "./middleware";

const LIVE_SLUG = "electrical-design-engineer-savanna-grid";
const req = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, cookie ? { headers: { cookie } } : undefined);
const rewriteOf = (res: Response) => res.headers.get("x-middleware-rewrite");

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
});
afterEach(() => vi.unstubAllEnvs());

describe("middleware: gone jobs", () => {
  it("runs on the Node runtime", () => {
    expect(config.runtime).toBe("nodejs");
  });

  it("rewrites expired job with 410", async () => {
    const res = await middleware(req(`/jobs/${EXPIRED_SLUG}`));
    expect(res.status).toBe(410);
    expect(rewriteOf(res)).toBe(`http://localhost:3000/jobs/${EXPIRED_SLUG}/gone`);
  });

  it("leaves live job alone", async () => {
    const res = await middleware(req(`/jobs/${LIVE_SLUG}`));
    expect(res.status).toBe(200);
    expect(rewriteOf(res)).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("leaves unknown and draft jobs to the page (404 there)", async () => {
    const draft = jobsInStore(getStore()).find((j) => j.status === "draft")!;
    for (const slug of ["no-such-role", draft.slug]) {
      const res = await middleware(req(`/jobs/${slug}`));
      expect(rewriteOf(res)).toBeNull();
    }
  });

  it("follows the expired_job scenario cookie", async () => {
    expect(rewriteOf(await middleware(req(`/jobs/${SCENARIO_EXPIRED_SLUG}`)))).toBeNull();
    const res = await middleware(req(`/jobs/${SCENARIO_EXPIRED_SLUG}`, "dev_scenario=expired_job"));
    expect(res.status).toBe(410);
  });

  it("ignores other paths: list, landing pages, apply", async () => {
    for (const path of ["/jobs", "/jobs/discipline/civil", `/jobs/${EXPIRED_SLUG}/apply`, "/jobs/discipline/gone", "/"]) {
      expect(rewriteOf(await middleware(req(path)))).toBeNull();
    }
  });

  it("survives malformed and very long slugs", async () => {
    for (const path of ["/jobs/%ff", "/jobs/%E0%A4", "/jobs/" + "a".repeat(5000), "/jobs/%3Cscript%3E"]) {
      const res = await middleware(req(path));
      expect(res.status).toBe(200);
      expect(rewriteOf(res)).toBeNull();
    }
  });

  it("rewrites closed and removed jobs too, read from the shared store (N3)", async () => {
    // The page render and the middleware read the same globalThis store: a change made through
    // the store (as a Server Action would) is seen by the next middleware call.
    const job = jobsInStore(getStore()).find((j) => j.slug === LIVE_SLUG)!;
    job.status = "closed";
    expect((await middleware(req(`/jobs/${LIVE_SLUG}`))).status).toBe(410);
    resetStore();
    expect((await middleware(req(`/jobs/${LIVE_SLUG}`))).status).toBe(200);
    removedJobIds(getStore()).add(job.id);
    expect((await middleware(req(`/jobs/${LIVE_SLUG}`))).status).toBe(410);
  });
});

describe("middleware: direct visits to the gone route", () => {
  it("answers 410 for a gone job", async () => {
    const res = await middleware(req(`/jobs/${EXPIRED_SLUG}/gone`));
    expect(res.status).toBe(410);
    expect(rewriteOf(res)).toBe(`http://localhost:3000/jobs/${EXPIRED_SLUG}/gone`);
  });

  it("leaves a live or unknown job to the page (redirect or 404 there)", async () => {
    for (const slug of [LIVE_SLUG, "no-such-role"]) {
      const res = await middleware(req(`/jobs/${slug}/gone`));
      expect(res.status).toBe(200);
      expect(rewriteOf(res)).toBeNull();
    }
  });
});

describe("middleware: slow status lookup", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("passes the request through after the timeout", async () => {
    vi.useFakeTimers();
    vi.spyOn(MockJobService.prototype, "status").mockReturnValue(new Promise(() => {}));
    let settled: Response | undefined;
    void middleware(req(`/jobs/${EXPIRED_SLUG}`)).then((r) => (settled = r));
    await vi.advanceTimersByTimeAsync(STATUS_TIMEOUT_MS - 100);
    expect(settled).toBeUndefined();
    await vi.advanceTimersByTimeAsync(200);
    expect(settled?.status).toBe(200);
    expect(rewriteOf(settled!)).toBeNull();
  });

  it("passes the request through when the lookup fails", async () => {
    vi.spyOn(MockJobService.prototype, "status").mockRejectedValue(new Error("backend down"));
    const res = await middleware(req(`/jobs/${EXPIRED_SLUG}`));
    expect(res.status).toBe(200);
  });
});

describe("store sharing (N3)", () => {
  it("a freshly loaded copy of the store module returns the same store", async () => {
    const first = getStore();
    vi.resetModules();
    const fresh = await import("@/mock/store");
    expect(fresh.getStore()).toBe(first);
  });
});

// ---------------------------------------------------------------------------------------------
// Task 5: auth rules, /dev gate, caching headers, origin check
// ---------------------------------------------------------------------------------------------

const BASE = "http://localhost:3000";
type ReqInit = { method?: string; cookie?: string; headers?: Record<string, string> };
const authReq = (path: string, init: ReqInit = {}) =>
  new NextRequest(`${BASE}${path}`, {
    method: init.method ?? "GET",
    headers: { host: "localhost:3000", ...(init.cookie ? { cookie: init.cookie } : {}), ...init.headers },
  });
const locationOf = (res: Response) => res.headers.get("location");

describe("middleware: matcher", () => {
  const pattern = new RegExp(`^${(config.matcher as string[]).find((m) => m.includes("(?!"))!}$`);
  it.each(["/", "/me", "/employer/jobs", "/admin", "/dev", "/jobs/x", "/jobs/x/apply", "/login", "/forbidden", "/api/uploads/sign", "/sprite.svg"])(
    "covers %s",
    (path) => expect(pattern.test(path)).toBe(true),
  );
  it.each(["/_next/static/chunks/a.js", "/_next/image", "/fonts/x.woff2", "/favicon.ico", "/sw.js", "/manifest.webmanifest"])(
    "skips %s",
    (path) => expect(pattern.test(path)).toBe(false),
  );
});

describe("middleware: guarded areas", () => {
  it("middleware redirects anonymous /me to /login?next=%2Fme", async () => {
    const res = await middleware(authReq("/me"));
    expect(res.status).toBe(307);
    expect(locationOf(res)).toBe(`${BASE}/login?next=%2Fme`);
  });

  it("keeps the query in next and never leaves the site", async () => {
    const res = await middleware(authReq("/me/alerts?tab=sms&x=%2F%2Fevil.com"));
    const loc = new URL(locationOf(res)!);
    expect(loc.origin).toBe(BASE);
    expect(loc.pathname).toBe("/login");
    expect(loc.searchParams.get("next")).toBe("/me/alerts?tab=sms&x=%2F%2Fevil.com");
  });

  it("encoded, upper-case and doubled-slash paths are guarded too", async () => {
    for (const path of ["/%6De", "/ME/saved", "/Admin", "/jobs/x/Apply"]) {
      const res = await middleware(authReq(path));
      expect(new URL(locationOf(res)!).pathname).toBe("/login");
    }
  });

  it("a plain anonymous POST is redirected with 303 so the browser does not re-post", async () => {
    const res = await middleware(authReq("/me/alerts", { method: "POST", headers: { origin: BASE } }));
    expect(res.status).toBe(303);
    expect(new URL(locationOf(res)!).pathname).toBe("/login");
  });

  it("a Next-Action header never skips the rules: anonymous GET /me with it still goes to login", async () => {
    const res = await middleware(authReq("/me", { headers: { "next-action": "x" } }));
    expect(res.status).toBe(307);
    expect(locationOf(res)).toBe(`${BASE}/login?next=%2Fme`);
  });

  it("a Next-Action header never skips the rules: an engineer's GET /employer with it is still 403", async () => {
    const { cookie } = await sessionCookieFor("engineer");
    const res = await middleware(authReq("/employer", { cookie, headers: { "next-action": "x" } }));
    expect(res.status).toBe(403);
    expect(rewriteOf(res)).toBe(`${BASE}/forbidden`);
  });

  it("an anonymous Server Action POST on a guarded page is refused with an action redirect to login", async () => {
    const res = await middleware(authReq("/me/alerts?tab=sms", { method: "POST", headers: { origin: BASE, "next-action": "abc" } }));
    expect(res.status).toBe(401);
    expect(res.headers.get("x-middleware-next")).toBeNull();
    expect(res.headers.get("x-action-redirect")).toBe("/login?next=%2Fme%2Falerts%3Ftab%3Dsms;push");
    expect(res.headers.get("content-type")).toMatch(/^text\/plain/);
    expect(locationOf(res)).toBeNull();
  });

  it("a Server Action POST by the wrong role on a guarded page is refused with an action redirect to /forbidden", async () => {
    const { cookie } = await sessionCookieFor("engineer");
    const res = await middleware(authReq("/employer/jobs", { method: "POST", cookie, headers: { origin: BASE, "next-action": "abc" } }));
    expect(res.status).toBe(403);
    expect(res.headers.get("x-middleware-next")).toBeNull();
    expect(res.headers.get("x-action-redirect")).toBe("/forbidden;push");
  });

  it("a Server Action POST by the right role passes to the action", async () => {
    const { cookie } = await sessionCookieFor("engineer");
    const res = await middleware(authReq("/me/alerts", { method: "POST", cookie, headers: { origin: BASE, "next-action": "abc" } }));
    expect(res.status).toBe(200);
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("a Server Action POST on a public page is left to the action's own guard", async () => {
    const res = await middleware(authReq("/jobs?q=civil", { method: "POST", headers: { origin: BASE, "next-action": "abc" } }));
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("a session whose user is gone (revoked, closed) goes to login and the cookie is cleared", async () => {
    const seal = await sealSession({ sid: "s-1", userId: "u-revoked", csrf: "c", issuedAt: Date.now() });
    const res = await middleware(authReq("/me", { cookie: `ec_session=${seal}` }));
    expect(new URL(locationOf(res)!).pathname).toBe("/login");
    const set = res.headers.get("set-cookie") ?? "";
    expect(set).toMatch(/ec_session=;/);
    expect(set).toMatch(/Max-Age=0/i);
  });

  it("a pending (2FA) session is not cleared by a guarded visit", async () => {
    const seal = await sealSession({ sid: "s-1", pendingUserId: DEMO_ACCOUNTS.admin.user.id, csrf: "c" });
    const res = await middleware(authReq("/me", { cookie: `ec_session=${seal}` }));
    expect(new URL(locationOf(res)!).pathname).toBe("/login");
    expect(res.headers.get("set-cookie")).toBeNull();
  });

  it("middleware rewrites engineer on /employer to /forbidden with 403", async () => {
    const { cookie } = await sessionCookieFor("engineer");
    const res = await middleware(authReq("/employer/jobs", { cookie }));
    expect(res.status).toBe(403);
    expect(rewriteOf(res)).toBe(`${BASE}/forbidden`);
    expect(locationOf(res)).toBeNull();
  });

  it("signed-in users without the role get 403, never a login redirect", async () => {
    for (const [account, path] of [
      ["employer_owner", "/me"],
      ["admin", "/employer"],
      ["engineer", "/admin"],
      ["employer_viewer", "/jobs/x/apply"],
    ] as const) {
      const { cookie } = await sessionCookieFor(account);
      const res = await middleware(authReq(path, { cookie }));
      expect(res.status, `${account} ${path}`).toBe(403);
      expect(locationOf(res)).toBeNull();
    }
  });

  it("middleware admin without verify gets 403 on /admin/verification", async () => {
    usersInStore(getStore()).get(DEMO_ACCOUNTS.admin.user.id)!.permissions = ["audit"];
    const { cookie } = await sessionCookieFor("admin");
    expect((await middleware(authReq("/admin/verification", { cookie }))).status).toBe(403);
    expect((await middleware(authReq("/admin/audit-log", { cookie }))).status).toBe(200);
    expect((await middleware(authReq("/admin", { cookie }))).status).toBe(200);
  });

  it("allows the right role through", async () => {
    for (const [account, path] of [
      ["engineer", "/me/saved"],
      ["employer_viewer", "/employer"],
      ["admin", "/admin/verification"],
      ["engineer", "/jobs/x/apply"],
    ] as const) {
      const { cookie } = await sessionCookieFor(account);
      const res = await middleware(authReq(path, { cookie }));
      expect(res.status, `${account} ${path}`).toBe(200);
      expect(rewriteOf(res)).toBeNull();
    }
  });

  it("a tampered session cookie is anonymous", async () => {
    const res = await middleware(authReq("/me", { cookie: "ec_session=Fe26.2**garbage" }));
    expect(new URL(locationOf(res)!).pathname).toBe("/login");
  });

  it("a session whose user lookup fails (server_error) is passed to the page, which fails closed", async () => {
    const { cookie } = await sessionCookieFor("engineer");
    const res = await middleware(authReq("/me", { cookie: `${cookie}; dev_scenario=server_error` }));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });

  it("/forbidden visited directly answers 403", async () => {
    const res = await middleware(authReq("/forbidden"));
    expect(res.status).toBe(403);
    expect(rewriteOf(res)).toBe(`${BASE}/forbidden`);
  });

  it.each([
    ["/too-many-requests", 429],
    ["/TOO-MANY-REQUESTS", 429],
    ["/maintenance", 503],
    ["/maintenance/", 503],
  ])("%s answers %i, with Retry-After", async (path, status) => {
    const res = await middleware(authReq(path));
    expect(res.status).toBe(status);
    expect(rewriteOf(res)).toBe(`${BASE}${path.toLowerCase().replace(/\/$/, "")}`);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

describe("middleware: /dev", () => {
  it("middleware /dev is 404 without MOCK", async () => {
    vi.stubEnv("SERVICES", "http");
    vi.stubEnv("API_BASE_URL", "https://api.example.test");
    for (const path of ["/dev", "/dev/styleguide", "/DEV"]) {
      const res = await middleware(authReq(path));
      expect(res.status, path).toBe(404);
    }
    const post = await middleware(authReq("/dev", { method: "POST", headers: { origin: BASE, "next-action": "x" } }));
    expect(post.status).toBe(404);
  });

  it("/dev is open to anyone in mock mode", async () => {
    expect((await middleware(authReq("/dev"))).status).toBe(200);
  });
});

describe("middleware: signed-in users visiting /login", () => {
  it("are sent to their dashboard", async () => {
    for (const [account, dest] of [
      ["engineer", "/me"],
      ["employer_owner", "/employer"],
      ["admin", "/admin"],
    ] as const) {
      const { cookie } = await sessionCookieFor(account);
      const res = await middleware(authReq("/login", { cookie }));
      expect(res.status).toBe(307);
      expect(locationOf(res)).toBe(`${BASE}${dest}`);
    }
  });

  it("follow a safe next, never a hostile one", async () => {
    const { cookie } = await sessionCookieFor("engineer");
    expect(locationOf(await middleware(authReq("/login?next=%2Fjobs%3Fq%3Da", { cookie })))).toBe(`${BASE}/jobs?q=a`);
    for (const next of ["//evil.com", "https://evil.com", "/%2F%2Fevil.com", "/\\evil.com"]) {
      const res = await middleware(authReq(`/login?next=${encodeURIComponent(next)}`, { cookie }));
      expect(locationOf(res)).toBe(`${BASE}/me`);
    }
  });

  it("anonymous visitors see the login page", async () => {
    const res = await middleware(authReq("/login"));
    expect(locationOf(res)).toBeNull();
  });
});

describe("middleware: caching headers", () => {
  it("middleware sets private no-store with session cookie", async () => {
    const { cookie } = await sessionCookieFor("engineer");
    for (const path of ["/", "/jobs", "/me", `/jobs/${EXPIRED_SLUG}`, "/employer"]) {
      const res = await middleware(authReq(path, { cookie }));
      expect(res.headers.get("cache-control"), path).toBe("private, no-store");
      expect(res.headers.get("x-ec-public"), path).toBeNull();
    }
  });

  it("even a dead or tampered session cookie gets private no-store", async () => {
    const res = await middleware(authReq("/jobs", { cookie: "ec_session=junk" }));
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });

  it("marks responses without a session public", async () => {
    for (const path of ["/", `/jobs/${LIVE_SLUG}`, `/jobs/${EXPIRED_SLUG}`, "/me"]) {
      const res = await middleware(authReq(path));
      expect(res.headers.get("x-ec-public"), path).toBe("1");
      expect(res.headers.get("cache-control"), path).toBeNull();
    }
  });

  it("410 rewrites keep working and carry the headers", async () => {
    const { cookie } = await sessionCookieFor("engineer");
    const res = await middleware(authReq(`/jobs/${EXPIRED_SLUG}`, { cookie }));
    expect(res.status).toBe(410);
    expect(res.headers.get("cache-control")).toBe("private, no-store");
  });
});

describe("middleware: request path header", () => {
  it("passes the real path to pages and overwrites a client-supplied one", async () => {
    const res = await middleware(authReq("/jobs?q=a", { headers: { "x-ec-path": "//evil.com" } }));
    expect(res.headers.get("x-middleware-request-x-ec-path")).toBe("/jobs?q=a");
  });
});

describe("middleware: origin check on unsafe methods", () => {
  it.each(["POST", "PUT", "PATCH", "DELETE"])("%s from a foreign Origin is 403", async (method) => {
    const res = await middleware(authReq("/jobs", { method, headers: { origin: "https://evil.com", "next-action": "abc" } }));
    expect(res.status).toBe(403);
  });

  it("a POST with no Origin is 403", async () => {
    expect((await middleware(authReq("/dev", { method: "POST", headers: { "next-action": "abc" } }))).status).toBe(403);
  });

  it("a same-origin POST goes through", async () => {
    const res = await middleware(authReq("/jobs", { method: "POST", headers: { origin: BASE, "next-action": "abc" } }));
    expect(res.status).toBe(200);
  });

  it("GET and HEAD are never checked", async () => {
    expect((await middleware(authReq("/jobs", { headers: { origin: "https://evil.com" } }))).status).toBe(200);
    expect((await middleware(authReq("/jobs", { method: "HEAD" }))).status).toBe(200);
  });
});

describe("middleware: Task 8 routes", () => {
  it("apply anonymous redirects to login with next", async () => {
    const path = `/jobs/${LIVE_SLUG}/apply`;
    const res = await middleware(authReq(path));
    expect(res.status).toBe(307);
    expect(locationOf(res)).toBe(`${BASE}/login?next=${encodeURIComponent(path)}`);
  });

  it("an anonymous apply POST (a form or action) is sent to login too, never run", async () => {
    const path = `/jobs/${LIVE_SLUG}/apply`;
    const action = await middleware(authReq(path, { method: "POST", headers: { origin: BASE, "next-action": "abc" } }));
    expect(action.status).toBe(401);
    expect(action.headers.get("x-action-redirect")).toBe(`/login?next=${encodeURIComponent(path)};push`);
  });

  it("guards the profile builder", async () => {
    expect(new URL(locationOf(await middleware(authReq("/me/profile/basics")))!).pathname).toBe("/login");
    const { cookie } = await sessionCookieFor("employer_owner");
    expect((await middleware(authReq("/me/profile", { cookie }))).status).toBe(403);
  });

  it("refuses a cross-origin upload sign or mock upload", async () => {
    for (const [method, path] of [["POST", "/api/uploads/sign"], ["PUT", `/api/mock-upload/up_${"a".repeat(32)}`]] as const) {
      const res = await middleware(authReq(path, { method, headers: { origin: "https://evil.example" } }));
      expect(res.status, path).toBe(403);
    }
  });
});
