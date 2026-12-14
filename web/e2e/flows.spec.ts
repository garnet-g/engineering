import { test, expect, type Browser, type Page } from "@playwright/test";
import { BASE_URL, resetData } from "./helpers";

// Task 7 authentication flows in a real browser (mock services). Demo values are mock-only:
// src/mock/fixtures/users.ts (password, authenticator / text code).
const PASSWORD = "engineers-demo";
const CODE = "246810";
const ENGINEER = "wanjiru.kamau@example.com";
const ADMIN = "baraka.mwangi@example.com";

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  await resetData(page);
});

async function logIn(page: Page, identifier: string, password: string, next?: string) {
  await page.goto(next === undefined ? "/login" : `/login?next=${encodeURIComponent(next)}`);
  await page.getByLabel(/Email or phone number/).fill(identifier);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Log in", exact: true }).click();
}

async function sessionCookie(page: Page) {
  return (await page.context().cookies()).find((c) => c.name === "ec_session");
}

async function noHorizontalScroll(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

/** The newest link in the /dev mock inbox. */
async function openNewestInboxLink(page: Page) {
  await page.goto("/dev");
  await page.getByRole("list", { name: "Sent messages" }).getByRole("link", { name: "Open the link" }).first().click();
}

test("login goes to next, logout is a POST that ends the session", async ({ page }) => {
  await logIn(page, ENGINEER, PASSWORD, "/jobs?q=civil");
  await page.waitForURL((u) => u.pathname === "/jobs" && u.searchParams.get("q") === "civil");
  await expect(page.getByRole("button", { name: "Account menu" }).first()).toBeVisible();
  const cookie = await sessionCookie(page);
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });

  await page.getByRole("button", { name: "Account menu" }).first().click();
  const [request] = await Promise.all([
    page.waitForRequest((r) => r.method() === "POST"),
    page.getByRole("button", { name: "Log out" }).click(),
  ]);
  expect(request.method()).toBe("POST");
  await page.waitForURL((u) => u.pathname === "/" && u.searchParams.get("signed_out") === "1");
  await expect(page.getByText("You have logged out.")).toBeVisible();
  expect(await sessionCookie(page)).toBeUndefined();
});

test("a wrong password gets one generic message and keeps only the identifier", async ({ page }) => {
  await logIn(page, ENGINEER, "not the password", "/jobs");
  await expect(page.locator("main").getByRole("alert")).toHaveText("Incorrect email or password");
  await expect(page.getByLabel(/Email or phone number/)).toHaveValue(ENGINEER);
  await expect(page.locator('input[name="password"]')).toHaveValue("");
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
  expect(await sessionCookie(page)).toBeUndefined();
});

test.describe("a hostile next never leaves the site", () => {
  for (const next of ["//evil.com", "https://evil.com/x", "/\\evil.com", "/%2F%2Fevil.com", "javascript:alert(1)"]) {
    test(`next=${next}`, async ({ browser }) => {
      const context = await browser.newContext({ baseURL: BASE_URL });
      const page = await context.newPage();
      try {
        await logIn(page, ENGINEER, PASSWORD, next);
        await page.waitForURL((u) => u.origin === BASE_URL && u.pathname === "/me");
        // Signed in, the login page itself also ignores it.
        const res = await page.request.get(`/login?next=${encodeURIComponent(next)}`, { maxRedirects: 0 });
        expect(res.status()).toBe(307);
        expect(new URL(res.headers()["location"]!, BASE_URL).toString()).toBe(`${BASE_URL}/me`);
      } finally {
        await context.close();
      }
    });
  }
});

test("2FA: the password alone does not sign an admin in; the code does", async ({ page }) => {
  await logIn(page, ADMIN, PASSWORD, "/jobs");
  await page.waitForURL((u) => u.pathname === "/login/2fa");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Enter your sign-in code");

  await page.goto("/dev");
  await expect(page.getByText("Not signed in.")).toBeVisible();
  await page.goto("/login/2fa");

  await page.getByLabel("6-digit code").fill("000000");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator("main").getByRole("alert")).toContainText("That code did not work");

  await page.getByLabel("6-digit code").fill(CODE);
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL((u) => u.pathname === "/jobs");
  await expect(page.getByRole("button", { name: "Account menu" }).first()).toBeVisible();
});

test("login works without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ baseURL: BASE_URL, javaScriptEnabled: false });
  const page = await context.newPage();
  try {
    await logIn(page, ENGINEER, PASSWORD, "/jobs");
    await page.waitForURL((u) => u.pathname === "/jobs");
    expect((await context.cookies()).some((c) => c.name === "ec_session")).toBe(true);
    // A wrong password re-renders the form with the message, still without JavaScript.
    await context.clearCookies();
    await logIn(page, ENGINEER, "wrong password");
    await expect(page.getByText("Incorrect email or password")).toBeVisible();
  } finally {
    await context.close();
  }
});

async function phone(browser: Browser) {
  const context = await browser.newContext({ baseURL: BASE_URL, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  return { context, page: await context.newPage() };
}

test("sign up as an engineer at 390 px, then verify the email from the link", async ({ browser }) => {
  const { context, page } = await phone(browser);
  try {
    await page.goto("/register");
    await noHorizontalScroll(page);
    await page.getByRole("link", { name: /I am an engineer/ }).click();
    await page.getByLabel(/Full name/).fill("Amani Odhiambo");
    await page.getByLabel(/Email address/).fill("amani.odhiambo@example.com");
    await page.getByLabel(/Phone number/).fill("+254 711 222 333");
    await page.getByLabel(/Discipline/).selectOption("civil");
    await page.locator('input[name="password"]').fill("a long enough password");
    await page.getByLabel(/I accept the/).check();
    await noHorizontalScroll(page);
    await page.getByRole("button", { name: "Create engineer account" }).click();
    await page.waitForURL((u) => u.pathname === "/verify/email");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Check your email");
    await expect(page.locator("[data-cooldown]")).toHaveAttribute("data-cooldown", "60");
    await expect(page.locator("[data-cooldown]")).toBeDisabled();

    await openNewestInboxLink(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Email address verified");
    await expect(page.getByRole("link", { name: "Log in to continue" })).toBeVisible();
  } finally {
    await context.close();
  }
});

test("sign up as an employer", async ({ page }) => {
  await page.goto("/register/employer");
  await page.getByLabel(/Your full name/).fill("Zawadi Mutua");
  await page.getByLabel(/Work email address/).fill("zawadi@kilele.example.com");
  await page.getByLabel(/Phone number/).fill("0722 333 444");
  await page.getByLabel(/Company name/).fill("Kilele Works");
  await page.getByLabel(/Registration number/).fill("PVT-2026-0042");
  await page.locator('input[name="password"]').fill("short");
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("button", { name: "Create employer account" }).click();
  await expect(page.getByText("Use at least 8 characters.")).toBeVisible();
  await expect(page.getByLabel(/Company name/)).toHaveValue("Kilele Works");
  await page.locator('input[name="password"]').fill("another long password");
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("button", { name: "Create employer account" }).click();
  await page.waitForURL((u) => u.pathname === "/verify/email");
});

test("forgot and reset password at 390 px", async ({ browser }) => {
  const { context, page } = await phone(browser);
  try {
    await page.goto("/forgot-password");
    await noHorizontalScroll(page);
    await page.getByLabel(/Email or phone number/).fill(ENGINEER);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.locator("main").getByRole("status")).toContainText("If an account uses that email address or phone number");

    await openNewestInboxLink(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Set a new password");
    await noHorizontalScroll(page);
    await page.locator('input[name="password"]').fill("a fresh password 7");
    await page.locator('input[name="confirm"]').fill("a fresh password 7");
    await page.getByRole("button", { name: "Set new password" }).click();
    await page.waitForURL((u) => u.pathname === "/login" && u.searchParams.get("reset") === "1");
    await expect(page.locator("main").getByRole("status")).toContainText("Your password has been changed");

    await logIn(page, ENGINEER, "a fresh password 7", "/jobs");
    await page.waitForURL((u) => u.pathname === "/jobs");
  } finally {
    await context.close();
  }
});

test("social sign-up (mock): a new user chooses a role, then is signed in", async ({ page }) => {
  await page.goto("/login?next=%2Fjobs");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  await page.waitForURL((u) => u.pathname === "/register/complete");
  await page.getByRole("radio", { name: /I am an engineer/ }).check();
  await page.getByLabel(/I accept the/).check();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL((u) => u.pathname === "/jobs");
  await expect(page.getByRole("button", { name: "Account menu" }).first()).toBeVisible();
});
