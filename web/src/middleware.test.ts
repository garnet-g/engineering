// @vitest-environment node
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EXPIRED_SLUG, SCENARIO_EXPIRED_SLUG } from "@/mock/fixtures/jobs";
import { MockJobService, jobsInStore, removedJobIds } from "@/mock/services/jobs";
import { getStore, resetStore } from "@/mock/store";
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
  it("runs on the Node runtime for single-segment job paths", () => {
    expect(config.runtime).toBe("nodejs");
    expect(config.matcher).toContain("/jobs/:slug");
    expect(config.matcher).toContain("/jobs/:slug/gone");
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
