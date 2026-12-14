import { test, expect, type Page } from "@playwright/test";
import { loginAs, resetData, setScenarios } from "./helpers";

// Task 9: the engineer area (E01, E04 to E07) in a real browser (mock services).

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  await resetData(page);
  await setScenarios(page, []);
  await loginAs(page, "engineer");
});

async function noHorizontalScroll(page: Page) {
  const width = page.viewportSize()!.width;
  expect(await page.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth])).toEqual([width, width]);
}

for (const vp of [
  { name: "phone", viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true },
  { name: "desktop", viewport: { width: 1280, height: 900 }, isMobile: false, hasTouch: false },
]) {
  test.describe(`at ${vp.viewport.width}px`, () => {
    test.use({ viewport: vp.viewport, isMobile: vp.isMobile, hasTouch: vp.hasTouch });

    test("every engineer page fits and keeps its navigation", async ({ page }) => {
      for (const path of ["/me", "/me/applications", "/me/applications/a-seed-geotech", "/me/applications/a-seed-roads?confirm=withdraw", "/me/saved", "/me/alerts"]) {
        await page.goto(path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await noHorizontalScroll(page);
        const nav = page.getByRole("navigation", { name: vp.name === "phone" ? "Quick links" : "Account" });
        await expect(nav).toBeVisible();
      }
    });
  });
}

test("withdraw: list, confirm, withdrawn; the button is gone and a repeat post changes nothing", async ({ page }) => {
  await page.goto("/me/applications");
  const row = page.getByRole("listitem").filter({ hasText: "Site Engineer, Roads" });
  await row.getByRole("link", { name: "Withdraw", exact: true }).click();
  await expect(page).toHaveURL(/\/me\/applications\/a-seed-roads\?confirm=withdraw$/);
  await page.getByRole("button", { name: "Yes, withdraw" }).click();
  await expect(page).toHaveURL(/\/me\/applications\/a-seed-roads\?done=withdrawn$/);
  await expect(page.getByRole("status")).toContainText("Your application is withdrawn.");
  await expect(page.getByRole("link", { name: "Withdraw application" })).toHaveCount(0);
  await page.goto("/me/applications?status=withdrawn");
  await expect(page.getByText("1 application")).toBeVisible();
  await expect(page.getByRole("link", { name: "Withdraw", exact: true })).toHaveCount(0);
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the withdraw confirmation and the alert form still work", async ({ page }) => {
    await page.goto("/me/applications/a-seed-qs");
    await page.getByRole("link", { name: "Withdraw application" }).click();
    await page.getByRole("button", { name: "Yes, withdraw" }).click();
    await expect(page.getByRole("status")).toContainText("Your application is withdrawn.");

    await page.goto("/me/alerts?from=discipline%3Dmechanical%26location%3Dkisumu");
    await page.getByRole("radio", { name: "Weekly" }).check();
    await page.getByRole("button", { name: "Create alert" }).click();
    await expect(page.getByRole("status")).toContainText("Alert created.");
    await expect(page.getByText("Mechanical engineering jobs in Kisumu", { exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Pause alert: Mechanical engineering jobs in Kisumu" }).click();
    await expect(page.getByRole("status")).toContainText("Alert paused.");
    await page.getByRole("button", { name: "Delete alert: Mechanical engineering jobs in Kisumu" }).click();
    await expect(page.getByRole("status")).toContainText("Alert deleted.");
    await expect(page.getByText("Mechanical engineering jobs in Kisumu", { exact: true })).toHaveCount(0);
  });
});

test("create an alert from an empty job search, prefilled", async ({ page }) => {
  await page.goto("/jobs?q=zzzz-nothing&discipline=software");
  await page.getByRole("link", { name: "create an alert" }).click();
  await expect(page).toHaveURL(/\/me\/alerts\?from=/);
  await expect(page.getByLabel(/Keywords/)).toHaveValue("zzzz-nothing");
  await expect(page.getByLabel("Discipline")).toHaveValue("software");
  await page.getByRole("button", { name: "Create alert" }).click();
  await expect(page.getByRole("status")).toContainText("Alert created.");
  await expect(page.getByText("Software engineering jobs matching “zzzz-nothing”", { exact: true })).toBeVisible();
  // The same search again is refused with a message, focus on it.
  await page.goto("/me/alerts?from=q%3Dzzzz-nothing%26discipline%3Dsoftware");
  await page.getByRole("button", { name: "Create alert" }).click();
  await expect(page.getByRole("region", { name: "Create an alert" }).getByRole("alert")).toContainText("You already have an alert for this search.");
  await expect(page.getByRole("region", { name: "Create an alert" }).getByRole("alert")).toBeFocused();
});

test("saved jobs: the expired one is marked and can be removed", async ({ page }) => {
  await page.goto("/me/saved");
  const expired = page.getByRole("listitem").filter({ hasText: "Site Engineer, Drainage" });
  await expect(expired.getByText("Expired")).toBeVisible();
  await expired.getByRole("button", { name: "Remove Site Engineer, Drainage from saved jobs" }).click();
  await expect(page.getByRole("status")).toContainText("Removed from your saved jobs.");
  await expect(page.getByRole("link", { name: "Site Engineer, Drainage" })).toHaveCount(0);
  await expect(page.getByText("2 saved jobs")).toBeVisible();
});

test("dashboard links: an interview goes to its application; empty lists offer actions", async ({ page }) => {
  await page.goto("/me");
  await page.getByRole("region", { name: "Upcoming interviews" }).getByRole("link", { name: "Geotechnical Engineer" }).click();
  await expect(page).toHaveURL(/\/me\/applications\/a-seed-geotech$/);
  await expect(page.getByRole("region", { name: "Interview" })).toContainText("In person");

  await setScenarios(page, ["empty_lists"]);
  await page.goto("/me");
  await expect(page.getByRole("heading", { name: "No applications yet" })).toBeVisible();
  await page.getByRole("link", { name: "Find a job" }).click();
  await expect(page).toHaveURL(/\/jobs$/);
});

test("another engineer's application is a 404", async ({ page }) => {
  const res = await page.goto("/me/applications/a-seed-amina");
  expect(res?.status()).toBe(404);
  await expect(page.getByText("Private to Amina.")).toHaveCount(0);
});
