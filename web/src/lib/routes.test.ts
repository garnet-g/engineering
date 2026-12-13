import { describe, expect, it } from "vitest";
import { ROUTES, href, roleDashboard, type RouteName } from "./routes";

describe("href", () => {
  it("encodes params", () => {
    expect(href("jobs.detail", { slug: "a b" })).toBe("/jobs/a%20b");
    expect(href("jobs.detail", { slug: "a/b?c" })).toBe("/jobs/a%2Fb%3Fc");
  });

  it("adds a query string", () => {
    expect(href("jobs.list", undefined, { q: "site engineer", page: "2" })).toBe("/jobs?q=site+engineer&page=2");
    expect(href("jobs.list", undefined, {})).toBe("/jobs");
  });

  it("throws on a missing param", () => {
    expect(() => href("jobs.detail")).toThrow(/slug/);
    expect(() => href("jobs.detail", {})).toThrow(/slug/);
  });

  it("builds every route with dummy params", () => {
    const names = Object.keys(ROUTES) as RouteName[];
    expect(names.length).toBeGreaterThan(60);
    for (const name of names) {
      const params: Record<string, string> = {};
      for (const m of ROUTES[name].matchAll(/:(\w+)/g)) params[m[1]!] = "x1";
      const built = href(name, params);
      expect(built.startsWith("/")).toBe(true);
      expect(built).not.toContain(":");
    }
  });

  it("includes the named extra routes", () => {
    for (const n of ["home.index", "jobs.list", "jobs.detail", "site.offline", "dev.index", "dev.styleguide", "billing.checkout", "errors.forbidden"]) {
      expect(ROUTES).toHaveProperty(n);
    }
  });
});

describe("roleDashboard", () => {
  it("maps each role", () => {
    expect(roleDashboard("engineer")).toBe("/me");
    expect(roleDashboard("employer")).toBe("/employer");
    expect(roleDashboard("admin")).toBe("/admin");
    expect(roleDashboard("partner")).toBe("/");
    expect(roleDashboard(null)).toBe("/");
  });
});
