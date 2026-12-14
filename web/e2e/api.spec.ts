import { request as pwRequest, test, expect, type APIRequestContext } from "@playwright/test";
import { BASE_URL, loginAs, setScenarios } from "./helpers";
import { EXPIRED_SLUG, LIVE_SLUG, type Account } from "./manifest";

let anon: APIRequestContext;
const signedIn: Partial<Record<Account, APIRequestContext>> = {};

async function as(account: Account): Promise<APIRequestContext> {
  if (!signedIn[account]) {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    await loginAs(ctx, account);
    signedIn[account] = ctx;
  }
  return signedIn[account]!;
}

test.beforeAll(async () => {
  anon = await pwRequest.newContext({ baseURL: BASE_URL });
});
test.afterAll(async () => {
  await anon.dispose();
  for (const c of Object.values(signedIn)) await c?.dispose();
});

const get = (ctx: APIRequestContext, path: string) => ctx.get(path, { maxRedirects: 0 });
/** The Location header as an absolute URL (Next sends same-origin locations as paths). */
const locationOf = (res: { headers(): Record<string, string> }) => new URL(res.headers()["location"]!, BASE_URL);

test.describe("job search and job pages", () => {
  test("/jobs?page=-3 200, and other hostile queries never 500", async () => {
    for (const q of ["page=-3", "page=0", "page=abc", "page=999999", "salary_min=abc", `q=${"x".repeat(600)}`, "q=%00", "q=%F0%9F%94%A7", "page=1&page=2"]) {
      expect((await get(anon, `/jobs?${q}`)).status(), q).toBe(200);
    }
  });

  test("expired job 410 with the gone page", async () => {
    const res = await get(anon, `/jobs/${EXPIRED_SLUG}`);
    expect(res.status()).toBe(410);
    expect(await res.text()).toContain("This role is closed");
  });
});

test.describe("guards", () => {
  test("anonymous on a guarded area goes to login with next", async () => {
    for (const [path, next] of [
      ["/me", "/me"],
      ["/employer/jobs?tab=open", "/employer/jobs?tab=open"],
      ["/admin/verification", "/admin/verification"],
      [`/jobs/${LIVE_SLUG}/apply`, `/jobs/${LIVE_SLUG}/apply`],
    ]) {
      const res = await get(anon, path!);
      expect(res.status(), path).toBe(307);
      const loc = locationOf(res);
      expect(loc.origin).toBe(BASE_URL);
      expect(loc.pathname).toBe("/login");
      expect(loc.searchParams.get("next")).toBe(next);
    }
  });

  test("wrong role gets the 403 page with status 403, not a login redirect", async () => {
    const eng = await as("engineer");
    for (const path of ["/employer", "/admin", "/admin/audit-log"]) {
      const res = await get(eng, path);
      expect(res.status(), path).toBe(403);
      expect(res.headers()["location"]).toBeUndefined();
      expect(await res.text()).toContain("You do not have access to this page");
    }
    const owner = await as("employer_owner");
    expect((await get(owner, "/me")).status()).toBe(403);
    expect((await get(owner, `/jobs/${LIVE_SLUG}/apply`)).status()).toBe(403);
  });

  test("a Next-Action header never skips the route rules", async () => {
    const action = { "next-action": "x" };
    const anonMe = await anon.get("/me", { maxRedirects: 0, headers: action });
    expect(anonMe.status()).toBe(307);
    expect(locationOf(anonMe).pathname).toBe("/login");
    const engEmployer = await (await as("engineer")).get("/employer", { maxRedirects: 0, headers: action });
    expect(engEmployer.status()).toBe(403);
    expect(await engEmployer.text()).toContain("You do not have access to this page");
    // A POST with the header (genuine action shape) on a guarded path: refused, with a redirect the
    // action client follows, and no page content.
    const post = await anon.post("/employer/jobs", { maxRedirects: 0, headers: { ...action, origin: BASE_URL }, data: "[]" });
    expect(post.status()).toBe(401);
    expect(post.headers()["x-action-redirect"]).toBe("/login?next=%2Femployer%2Fjobs;push");
    expect(await post.text()).toBe("Sign in required");
  });

  test("the right role passes the middleware (no page yet: 404, not 403 or login)", async () => {
    expect((await get(await as("engineer"), "/me/messages")).status()).toBe(404);
    expect((await get(await as("employer_viewer"), "/employer")).status()).toBe(404);
    expect((await get(await as("admin"), "/admin/verification")).status()).toBe(404);
  });

  test("signed-in user visiting /login goes to their dashboard or a safe next", async () => {
    const eng = await as("engineer");
    expect(locationOf(await get(eng, "/login")).pathname).toBe("/me");
    expect(locationOf(await get(eng, "/login?next=%2Fjobs%3Fq%3Da")).href).toBe(`${BASE_URL}/jobs?q=a`);
    for (const next of ["//evil.com", "https://evil.com", "/%2F%2Fevil.com", "/\\evil.com", "/%0d%0aSet-Cookie:x"]) {
      expect(locationOf(await get(eng, `/login?next=${encodeURIComponent(next)}`)).href, next).toBe(`${BASE_URL}/me`);
    }
    const admin = await as("admin");
    expect(locationOf(await get(admin, "/login")).pathname).toBe("/admin");
  });
});

test.describe("headers", () => {
  // `next dev` replaces a page's Cache-Control with its own "no-store, must-revalidate"; `next start`
  // sends "private, no-cache, no-store, ..." for these dynamic pages. A redirect the middleware
  // makes itself keeps its "private, no-store" in both.
  test("private no-store with a session cookie, x-ec-public without", async () => {
    const eng = await as("engineer");
    for (const path of ["/", "/jobs", `/jobs/${LIVE_SLUG}`, `/jobs/${EXPIRED_SLUG}`, "/dev"]) {
      const h = (await get(eng, path)).headers();
      expect(h["cache-control"], path).toContain("no-store");
      expect(h["x-ec-public"], path).toBeUndefined();
      expect((await get(anon, path)).headers()["x-ec-public"], path).toBe("1");
    }
    for (const path of ["/login"]) {
      expect((await get(eng, path)).headers()["cache-control"], path).toBe("private, no-store");
    }
  });

  test("the session cookie is HttpOnly and SameSite=Lax", async () => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    await loginAs(ctx, "engineer");
    const cookie = (await ctx.storageState()).cookies.find((c) => c.name === "ec_session")!;
    expect(cookie.httpOnly).toBe(true);
    expect(cookie.sameSite).toBe("Lax");
    expect(cookie.value).not.toContain("u-eng");
    await ctx.dispose();
  });
});

test.describe("CSRF and origin", () => {
  async function switchFormId(ctx: APIRequestContext): Promise<string> {
    const html = await (await ctx.get("/dev")).text();
    return html.split("<form").find((f) => f.includes('name="account"'))!.match(/name="(\$ACTION_ID_[0-9a-f]+)"/)![1]!;
  }

  for (const [label, headers] of [
    ["foreign Origin", { origin: "https://evil.com" }],
    ["no Origin", {}],
    ["Origin of another local port", { origin: "http://localhost:3999" }],
  ] as const) {
    test(`server action from ${label} is rejected and changes nothing`, async () => {
      const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
      const form = new FormData();
      form.append(await switchFormId(ctx), "");
      form.append("account", "admin");
      const res = await ctx.post("/dev", { multipart: form, headers, maxRedirects: 0 });
      expect(res.status()).toBe(403);
      expect((await ctx.storageState()).cookies.find((c) => c.name === "ec_session")).toBeUndefined();
      expect((await get(ctx, "/admin")).status()).toBe(307); // still anonymous
      await ctx.dispose();
    });
  }

  test("a fetch-style action call from a foreign Origin is rejected too", async () => {
    const res = await anon.post("/jobs", {
      headers: { origin: "https://evil.com", "next-action": "0".repeat(40), "content-type": "text/plain;charset=UTF-8" },
      data: '["j-101"]',
      maxRedirects: 0,
    });
    expect(res.status()).toBe(403);
  });
});

test.describe("dev scenarios", () => {
  test("server_error renders the error state with 500; /dev keeps working", async () => {
    const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
    await setScenarios(ctx, ["server_error"]);
    for (const path of ["/", "/jobs", `/jobs/${LIVE_SLUG}`]) {
      const res = await get(ctx, path);
      expect(res.status(), path).toBe(500); // the error page itself is checked in a browser (session.spec)
    }
    expect((await get(ctx, "/dev")).status()).toBe(200);
    await setScenarios(ctx, []);
    expect((await get(ctx, "/")).status()).toBe(200);
    await ctx.dispose();
  });
});
