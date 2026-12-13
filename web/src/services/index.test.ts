import { afterEach, describe, expect, it, vi } from "vitest";
import { setMockCookies } from "../../test/next-mocks";
import { MockAuthService } from "@/mock/services/auth";
import { getServices } from "./index";

afterEach(() => {
  vi.unstubAllEnvs();
  setMockCookies({});
});

describe("getServices", () => {
  it("returns all ten services in mock mode", async () => {
    vi.stubEnv("MOCK", "1");
    vi.stubEnv("SERVICES", "");
    const s = await getServices();
    expect(Object.keys(s).sort()).toEqual(
      ["admin", "applications", "auth", "employers", "jobs", "messaging", "notifications", "plans", "profiles", "uploads"],
    );
  });

  it("uses mock when SERVICES=mock", async () => {
    vi.stubEnv("SERVICES", "mock");
    setMockCookies({ dev_scenario: "empty_lists,bogus" });
    expect((await getServices()).auth).toBeInstanceOf(MockAuthService);
  });

  it("uses mock in development when neither SERVICES nor MOCK is set", async () => {
    vi.stubEnv("SERVICES", "");
    vi.stubEnv("MOCK", "");
    vi.stubEnv("NODE_ENV", "development");
    expect((await getServices()).auth).toBeInstanceOf(MockAuthService);
  });

  it("production with neither set and no API_BASE_URL throws", async () => {
    vi.stubEnv("SERVICES", "");
    vi.stubEnv("MOCK", "");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("API_BASE_URL", "");
    await expect(getServices()).rejects.toThrow("set MOCK=1 for mock data");
  });

  it("http mode without API_BASE_URL throws", async () => {
    vi.stubEnv("SERVICES", "http");
    vi.stubEnv("API_BASE_URL", "");
    await expect(getServices()).rejects.toThrow("API_BASE_URL is required when SERVICES=http");
  });

  it("http mode with API_BASE_URL builds all ten services", async () => {
    vi.stubEnv("SERVICES", "http");
    vi.stubEnv("API_BASE_URL", "https://api.example.test");
    expect(Object.keys(await getServices())).toHaveLength(10);
  });
});

describe("now", () => {
  it("follows MOCK_NOW in mock mode and ignores it in http mode", async () => {
    const { now } = await import("./index");
    vi.stubEnv("MOCK_NOW", "2030-01-01T00:00:00Z");
    vi.stubEnv("SERVICES", "mock");
    expect(now().toISOString()).toBe("2030-01-01T00:00:00.000Z");
    vi.stubEnv("SERVICES", "http");
    expect(now().getFullYear()).not.toBe(2030);
  });
});

describe("isMockMode", () => {
  it("follows the same rule as getServices", async () => {
    const { isMockMode } = await import("./index");
    vi.stubEnv("SERVICES", "");
    vi.stubEnv("MOCK", "");
    vi.stubEnv("NODE_ENV", "development");
    expect(isMockMode()).toBe(true);
    vi.stubEnv("NODE_ENV", "production");
    expect(isMockMode()).toBe(false);
    vi.stubEnv("MOCK", "1");
    expect(isMockMode()).toBe(true);
    vi.stubEnv("SERVICES", "http");
    expect(isMockMode()).toBe(false);
  });
});
