// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { register } from "./instrumentation";

afterEach(() => vi.unstubAllEnvs());

describe("start-up check", () => {
  it("throws without SESSION_SECRET outside mock mode", async () => {
    vi.stubEnv("SERVICES", "http");
    vi.stubEnv("SESSION_SECRET", "");
    await expect(register()).rejects.toThrow(/SESSION_SECRET/);
  });

  it("passes with a secret, in mock mode, and during next build", async () => {
    vi.stubEnv("SERVICES", "http");
    vi.stubEnv("SESSION_SECRET", "k".repeat(32));
    await expect(register()).resolves.toBeUndefined();
    vi.stubEnv("SESSION_SECRET", "");
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await expect(register()).resolves.toBeUndefined();
    vi.stubEnv("NEXT_PHASE", "");
    vi.stubEnv("SERVICES", "mock");
    await expect(register()).resolves.toBeUndefined();
  });
});

describe("start-up check: SITE_URL", () => {
  it("fails a production start or build without SITE_URL", async () => {
    vi.stubEnv("SERVICES", "mock");
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SITE_URL", "");
    await expect(register()).rejects.toThrow(/SITE_URL/);
    vi.stubEnv("NEXT_PHASE", "phase-production-build");
    await expect(register()).rejects.toThrow(/SITE_URL/);
    vi.stubEnv("SITE_URL", "https://engineers.example");
    await expect(register()).resolves.toBeUndefined();
  });
});

describe("start-up check: TRUSTED_PROXY_HOPS", () => {
  it("warns once (one line) in production when it is unset, without failing", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubEnv("SERVICES", "mock");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SITE_URL", "https://engineers.example");
    vi.stubEnv("TRUSTED_PROXY_HOPS", undefined as unknown as string);
    await expect(register()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(String(warn.mock.calls[0]![0])).toMatch(/TRUSTED_PROXY_HOPS/);
    expect(String(warn.mock.calls[0]![0])).not.toContain("\n");
    warn.mockClear();
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    await register();
    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("TRUSTED_PROXY_HOPS", undefined as unknown as string);
    await register();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
