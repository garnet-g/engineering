import { defineConfig, devices } from "@playwright/test";

// Playwright runs its own `next dev` (mock services) on E2E_PORT, default 3100, with its own build
// folder so it never touches the `.next` of a dev server already running on :3000.
const PORT = process.env.E2E_PORT ?? "3100";
const BASE_URL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "e2e",
  // One server and one shared mock store: run files one at a time so their state does not mix.
  workers: 1,
  fullyParallel: false,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: process.env.CI ? "github" : "list",
  forbidOnly: !!process.env.CI,
  use: { baseURL: BASE_URL, trace: "retain-on-failure" },
  projects: [
    { name: "api", testMatch: /api\.spec\.ts$/ },
    { name: "smoke", testMatch: /(smoke|session)\.spec\.ts$/, use: { ...devices["Desktop Chrome"] } },
    { name: "flows", testMatch: /flows\.spec\.ts$/, use: { ...devices["Desktop Chrome"] } },
  ],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `${BASE_URL}/dev`,
    reuseExistingServer: false,
    timeout: 240_000,
    env: { MOCK: "1", SERVICES: "mock", NEXT_DIST_DIR: ".next-e2e", NEXT_TELEMETRY_DISABLED: "1" },
  },
});
