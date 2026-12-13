import { test, expect } from "@playwright/test";
import { loginAs, resetData, setScenarios } from "./helpers";
import { LIVE_SLUG } from "./manifest";

// Browser checks of the session lifecycle. Same Origin and CSRF checks as production are on
// (Next's action Origin check and the middleware's).

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  await resetData(page);
});

test("save a job, reload, still saved; then unsave", async ({ page }) => {
  await loginAs(page, "engineer");
  await page.goto(`/jobs/${LIVE_SLUG}`);
  const toggle = page.getByRole("complementary").getByRole("button", { name: /^(Saved|Save for later)$/ });
  const before = (await toggle.getAttribute("aria-pressed")) === "true";
  for (const want of [!before, before]) {
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", String(want));
    await expect(toggle).toHaveText(want ? "Saved" : "Save for later");
    await page.reload();
    await expect(toggle).toHaveAttribute("aria-pressed", String(want));
  }
});

test("server_error scenario shows the error page; /dev still works", async ({ page }) => {
  await setScenarios(page, ["server_error"]);
  try {
    await page.goto("/jobs");
    await expect(page.getByRole("heading", { name: "Something went wrong" })).toBeVisible();
    await page.goto("/dev");
    await expect(page.getByRole("heading", { name: "Dev tools" })).toBeVisible();
  } finally {
    await setScenarios(page, []);
  }
});

test("session expiry during a Server Action sends the user to /login?next=<current page>", async ({ page, context }) => {
  await loginAs(page, "engineer");
  await page.goto("/jobs?q=civil");
  const heart = page.locator("main").getByRole("button", { name: /^Save / }).first();
  await expect(heart).toBeVisible();
  await context.clearCookies(); // the session ends while the page is open
  await heart.click();
  await page.waitForURL((url) => url.pathname === "/login");
  expect(new URL(page.url()).searchParams.get("next")).toBe("/jobs?q=civil");
});

test("log out from the account menu is a POST that ends the session", async ({ page, context }) => {
  await loginAs(page, "employer_owner");
  await page.goto("/jobs");
  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("button", { name: "Log out" }).click();
  await page.waitForURL((url) => url.pathname === "/" && url.searchParams.get("signed_out") === "1");
  expect((await context.cookies()).find((c) => c.name === "ec_session")).toBeUndefined();
  await expect(page.getByRole("link", { name: "Log in" }).first()).toBeVisible();
});

test("log out with a session that already ended goes to login (logout is guarded)", async ({ page, context }) => {
  await loginAs(page, "employer_owner");
  await page.goto("/jobs?q=civil");
  await page.getByRole("button", { name: "Account menu" }).click();
  await context.clearCookies();
  await page.getByRole("button", { name: "Log out" }).click();
  await page.waitForURL((url) => url.pathname === "/login");
  expect(new URL(page.url()).searchParams.get("next")).toBe("/jobs?q=civil");
});

test("/dev switches between the five accounts and the header follows", async ({ page }) => {
  await page.goto("/dev");
  for (const [label, name] of [
    ["Engineer", "Wanjiru Kamau"],
    ["Employer owner", "Otieno Ochieng"],
    ["Employer recruiter", "Njeri Wambui"],
    ["Employer viewer", "Achieng Atieno"],
    ["Admin", "Baraka Mwangi"],
  ]) {
    await page.getByRole("button", { name: new RegExp(`^${label}`) }).click();
    await expect(page.getByText(`Signed in as ${name}`)).toBeVisible();
    await expect(page.getByRole("button", { name: "Account menu" }).first()).toBeVisible();
  }
  await page.getByRole("button", { name: /^Signed out/ }).click();
  await expect(page.getByText("Not signed in.")).toBeVisible();
});
