// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { absoluteUrl, assertSiteUrl, siteUrl } from "./site-url";

afterEach(() => vi.unstubAllEnvs());

describe("siteUrl", () => {
  it("uses SITE_URL", () => {
    vi.stubEnv("SITE_URL", "https://engineers.example");
    expect(absoluteUrl("/jobs")).toBe("https://engineers.example/jobs");
  });

  it("falls back to the local server outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("SITE_URL", "");
    expect(siteUrl().href).toBe("http://localhost:3000/");
    expect(() => assertSiteUrl()).not.toThrow();
  });

  it("throws in production when SITE_URL is unset or not an http(s) URL", () => {
    vi.stubEnv("NODE_ENV", "production");
    for (const v of ["", "not a url", "ftp://x.example"]) {
      vi.stubEnv("SITE_URL", v);
      expect(() => siteUrl()).toThrow(/SITE_URL/);
      expect(() => assertSiteUrl()).toThrow(/SITE_URL/);
    }
    vi.stubEnv("SITE_URL", "https://engineers.example");
    expect(() => assertSiteUrl()).not.toThrow();
  });
});
