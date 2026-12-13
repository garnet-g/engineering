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
