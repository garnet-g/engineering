import { afterEach, describe, expect, it, vi } from "vitest";
import { setMockCookies } from "../../test/next-mocks";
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
    await expect(getServices()).resolves.toBeTruthy();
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
