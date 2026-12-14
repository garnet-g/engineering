// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMockCookies } from "../../test/next-mocks";
import { EXPIRED_SLUG } from "@/mock/fixtures/jobs";
import { HIDDEN_HANDLE } from "@/mock/fixtures/profiles";
import { jobsInStore } from "@/mock/services/jobs";
import { getStore, resetStore } from "@/mock/store";
import robots from "./robots";
import sitemap from "./sitemap";

const SITE = "https://engineers.example";

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  vi.stubEnv("SITE_URL", SITE);
  resetStore();
  setMockCookies({});
});
afterEach(() => vi.unstubAllEnvs());

describe("sitemap", () => {
  it("sitemap lists live jobs and excludes draft and expired", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    const jobs = jobsInStore(getStore());
    const live = jobs.filter((j) => j.status === "live");
    expect(live.length).toBeGreaterThan(12); // more than one search page
    for (const j of live) expect(urls).toContain(`${SITE}/jobs/${j.slug}`);
    for (const j of jobs.filter((x) => x.status !== "live")) expect(urls).not.toContain(`${SITE}/jobs/${j.slug}`);
    expect(urls).not.toContain(`${SITE}/jobs/${EXPIRED_SLUG}`);
  });

  it("lists static pages, companies, discipline and location pages, all absolute and unique", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    for (const path of ["/", "/jobs", "/companies", "/pricing", "/about", "/contact", "/help", "/terms", "/privacy"]) {
      expect(urls).toContain(`${SITE}${path}`);
    }
    expect(urls).toContain(`${SITE}/companies/mara-structures`);
    expect(urls).toContain(`${SITE}/jobs/discipline/civil`);
    expect(urls).toContain(`${SITE}/jobs/location/nairobi`);
    expect(urls.every((u) => u.startsWith(SITE))).toBe(true);
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("never lists private areas or profiles", async () => {
    const urls = (await sitemap()).map((e) => e.url);
    const paths = urls.map((u) => new URL(u).pathname);
    for (const bad of ["/me", "/employer", "/admin", "/dev", "/api", "/billing", "/engineers"]) {
      expect(paths.some((p) => p === bad || p.startsWith(`${bad}/`))).toBe(false);
    }
    expect(urls.some((u) => u.includes(HIDDEN_HANDLE))).toBe(false);
  });
});

describe("robots", () => {
  it("robots disallows /me /employer /admin /dev /api", () => {
    const r = robots();
    const rules = [r.rules].flat();
    const disallow = rules.flatMap((rule) => [rule.disallow ?? []].flat());
    for (const path of ["/me", "/employer", "/admin", "/dev", "/api"]) expect(disallow).toContain(path);
    expect(rules[0]!.userAgent).toBe("*");
    expect(r.sitemap).toBe(`${SITE}/sitemap.xml`);
  });
});
