import { test, expect, type Page } from "@playwright/test";
import { BASE_URL, loginAs, resetData, setScenarios } from "./helpers";
import { LIVE_SLUG } from "./manifest";

// Task 8: profile builder, uploads and the apply flow in a real browser (mock services).

const PASSWORD = "engineers-demo"; // mock-only demo password (src/mock/fixtures/users.ts)
const ENGINEER = "wanjiru.kamau@example.com";
const PDF = Buffer.from("%PDF-1.4\n1 0 obj <</Type /Catalog>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n");

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  await resetData(page);
  await setScenarios(page, []);
});

async function noHorizontalScroll(page: Page) {
  // innerWidth alone is not enough: on a phone, content that overflows widens the layout viewport
  // (and innerWidth with it), so compare against the viewport size we asked for.
  const width = page.viewportSize()!.width;
  expect(await page.evaluate(() => [window.innerWidth, document.documentElement.scrollWidth])).toEqual([width, width]);
}

test.describe("profile builder on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("a step saves itself and shows the tick and the new percent", async ({ page }) => {
    await loginAs(page, "engineer");
    await page.goto("/me/profile");
    await noHorizontalScroll(page);
    await expect(page.getByRole("meter", { name: /Profile strength/ })).toHaveAttribute("aria-valuenow", "100");

    await page.getByRole("link", { name: "Edit skills" }).click();
    await expect(page).toHaveURL(/\/me\/profile\/skills$/);
    await noHorizontalScroll(page);
    const skills = page.getByLabel("Skills");
    await skills.fill("Structural design");
    // Saves on its own after a pause: one skill is not enough, so the meter drops.
    await expect(page.getByRole("status").filter({ hasText: "Saved at" })).toBeVisible();
    await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow", "86");
    await expect(skills).toBeFocused();

    await skills.fill("Structural design, Site supervision, Eurocode");
    await expect(page.getByRole("meter")).toHaveAttribute("aria-valuenow", "100");
    await page.reload();
    await expect(page.getByLabel("Skills")).toHaveValue("Structural design, Site supervision, Eurocode");
  });

  test("registration number is required once a body is chosen; list rows save with the button", async ({ page }) => {
    await loginAs(page, "engineer");
    await page.goto("/me/profile/certifications");
    await page.getByLabel("Registration number").fill("");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const number = page.getByLabel("Registration number");
    await expect(page.getByText("Enter your registration number.")).toBeVisible();
    await expect(number).toBeFocused();
    await number.fill("A-20001");
    await page.getByRole("button", { name: "Save and continue" }).click();
    await expect(page).toHaveURL(/\/me\/profile\/portfolio$/);
    await noHorizontalScroll(page);
  });

  test("an upload shows its progress, locks saving, then saves itself", async ({ page }) => {
    await loginAs(page, "engineer");
    await page.goto("/me/profile/preferences");
    await noHorizontalScroll(page);

    // Hold the PUT so the in-progress state can be seen.
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    await page.route("**/api/mock-upload/**", async (route) => {
      if (route.request().method() === "PUT") await held;
      await route.continue();
    });
    await page.getByLabel("Your CV").setInputFiles({ name: "New CV.pdf", mimeType: "application/pdf", buffer: PDF });
    await expect(page.getByRole("progressbar", { name: "Uploading New CV.pdf" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Save and finish" })).toBeDisabled();
    release();
    await expect(page.getByText("New CV.pdf", { exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
    await expect(page.getByRole("status").filter({ hasText: "Saved at" })).toBeVisible();
    await page.unroute("**/api/mock-upload/**");

    await page.reload();
    await expect(page.getByText("New CV.pdf", { exact: true })).toBeVisible();
  });

  test("upload errors: a wrong type is refused in the page, a fake PDF by storage", async ({ page }) => {
    await loginAs(page, "engineer");
    await page.goto("/me/profile/preferences");
    const input = page.getByLabel("Your CV");
    await input.setInputFiles({ name: "setup.exe", mimeType: "application/x-msdownload", buffer: Buffer.from("MZ") });
    await expect(page.locator("main").getByRole("alert")).toHaveText("Choose a PDF file.");
    await input.setInputFiles({ name: "cv.pdf", mimeType: "application/pdf", buffer: Buffer.from("<html><script>alert(1)</script></html>") });
    await expect(page.locator("main").getByRole("alert")).toHaveText("This file is not a real PDF file.");
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeEnabled();
    // The profile CV is untouched.
    await page.reload();
    await expect(page.getByText("Wanjiru Kamau CV.pdf")).toBeVisible();
  });
});

test("apply from a job through to confirmation", async ({ page }) => {
  // Signed out, Apply goes through the login page and back.
  await page.goto(`/jobs/${LIVE_SLUG}`);
  await page.getByRole("link", { name: "Apply with your profile" }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel(/Email or phone number/).fill(ENGINEER);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
  await page.waitForURL(`${BASE_URL}/jobs/${LIVE_SLUG}/apply`);

  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Apply for Electrical Design Engineer");
  await expect(page.getByRole("radio", { name: /Use the CV on my profile/ })).toBeChecked();
  // A required question left empty is caught.
  await page.getByRole("button", { name: "Send application" }).click();
  await expect(page.getByText("Answer this question.")).toBeVisible();
  await expect(page.getByLabel(/How much notice/)).toBeFocused();

  const letter = '<script>window.__pwned = 1</script>I would like to join the grid team.';
  await page.getByLabel(/How much notice/).fill("One month");
  await page.getByLabel(/Cover letter/).fill(letter);
  await page.getByRole("button", { name: "Send application" }).click();
  await page.waitForURL(`${BASE_URL}/jobs/${LIVE_SLUG}/apply/done`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Application sent");
  await expect(page.getByText(letter)).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned)).toBeUndefined();
  await expect(page.getByRole("link", { name: "Wanjiru Kamau CV.pdf" })).toHaveAttribute("href", /\/api\/mock-upload\/up_/);

  // The CV link serves the stored PDF as a download, for this user only.
  const cvHref = (await page.getByRole("link", { name: "Wanjiru Kamau CV.pdf" }).getAttribute("href"))!;
  const cv = await page.request.get(cvHref);
  expect(cv.status()).toBe(200);
  expect(cv.headers()["content-type"]).toBe("application/pdf");
  expect(cv.headers()["content-disposition"]).toMatch(/^attachment;/);
  expect(cv.headers()["x-content-type-options"]).toBe("nosniff");

  // A second visit says it is done; no second form.
  await page.goto(`/jobs/${LIVE_SLUG}/apply`);
  await expect(page.getByRole("heading", { name: "You have already applied" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send application" })).toHaveCount(0);
});

test("apply with a new CV upload at 390 px", async ({ browser }) => {
  const context = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const page = await context.newPage();
  try {
    await loginAs(page, "engineer");
    const slug = "senior-structural-engineer-mara-structures";
    await page.goto(`/jobs/${slug}/apply`);
    await noHorizontalScroll(page);
    await page.getByLabel("Upload a CV").setInputFiles({ name: "Tailored CV.pdf", mimeType: "application/pdf", buffer: PDF });
    await expect(page.getByText("Tailored CV.pdf", { exact: true })).toBeVisible();
    await expect(page.getByRole("radio", { name: "Upload a different CV" })).toBeChecked();
    await page.getByRole("button", { name: "Send application" }).click();
    await page.waitForURL(`${BASE_URL}/jobs/${slug}/apply/done`);
    await expect(page.getByRole("link", { name: "Tailored CV.pdf" })).toBeVisible();
    await noHorizontalScroll(page);
  } finally {
    await context.close();
  }
});

test("the gates: unverified email and a thin profile get a message, not the form", async ({ page }) => {
  await loginAs(page, "engineer");
  await setScenarios(page, ["email_unverified"]);
  await page.goto(`/jobs/${LIVE_SLUG}/apply`);
  await expect(page.getByRole("heading", { name: "Verify your email address first" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send application" })).toHaveCount(0);

  await setScenarios(page, ["profile_low"]);
  await page.goto(`/jobs/${LIVE_SLUG}/apply`);
  await expect(page.getByRole("heading", { name: "Finish your profile to apply" })).toBeVisible();
  await page.getByRole("list", { name: "Missing from your profile" }).getByRole("link", { name: "Add your education" }).click();
  await expect(page).toHaveURL(/\/me\/profile\/education$/);
  await setScenarios(page, []);
});
