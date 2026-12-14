import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { request as pwRequest, test, expect, type APIRequestContext } from "@playwright/test";
import { BASE_URL, loginAs, setScenarios } from "./helpers";
import { EVERYONE, EXEMPT, MANIFEST, type Who } from "./manifest";

const APP_DIR = fileURLToPath(new URL("../src/app", import.meta.url));

/** Every page.tsx / route.ts under src/app as a route pattern: groups removed, `[x]` kept. */
function routeFiles(dir = APP_DIR): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...routeFiles(full));
    else if (/^(page\.tsx|route\.ts)$/.test(name)) {
      const segs = relative(APP_DIR, dir).split(sep).filter((s) => s && !/^\(.*\)$/.test(s));
      out.push("/" + segs.join("/"));
    }
  }
  return out;
}

/** A route pattern as a regex over manifest paths (query ignored). */
function patternRegex(route: string): RegExp {
  const body = route
    .split("/")
    .map((seg) => (/^\[.*\]$/.test(seg) ? "[^/]+" : seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("/");
  return new RegExp(`^${body === "" ? "/" : body}$`);
}

test("every page and route file is in manifest or EXEMPT", () => {
  const paths = MANIFEST.map((c) => c.path.split("?")[0]!);
  const files = routeFiles();
  expect(files.length).toBeGreaterThan(5);
  const missing = files.filter((f) => !EXEMPT.includes(f) && !paths.some((p) => patternRegex(f).test(p)));
  expect(missing, "add these routes to e2e/manifest.ts").toEqual([]);
  const stale = EXEMPT.filter((e) => !files.includes(e));
  expect(stale, "EXEMPT names routes that do not exist").toEqual([]);
});

test.describe("manifest walk", () => {
  test.describe.configure({ mode: "serial" });

  for (const who of EVERYONE) {
    test(`every manifest case as ${who}`, async () => {
      const ctx: APIRequestContext = await pwRequest.newContext({ baseURL: BASE_URL });
      try {
        if (who !== "anon") await loginAs(ctx, who);
        const failures: string[] = [];
        for (const c of MANIFEST.filter((m) => m.as === who)) {
          const res = await ctx.get(c.path, { maxRedirects: 0 });
          if (res.status() !== c.status) failures.push(`GET ${c.path} as ${who}: ${res.status()} (expected ${c.status})`);
          checkSignedIn(who, c.path, res.headers(), failures);
        }
        expect(failures).toEqual([]);
      } finally {
        await ctx.dispose();
      }
    });
  }
});

/** Signed-in visitors are never sent to /login, and no response to them may be stored. */
function checkSignedIn(who: Who, path: string, headers: Record<string, string>, failures: string[]) {
  if (who === "anon") {
    if (headers["x-ec-public"] !== "1") failures.push(`${path} as anon: no x-ec-public`);
    return;
  }
  const loc = headers["location"] ?? "";
  if (new URL(loc || "/", BASE_URL).pathname === "/login" && loc) failures.push(`${path} as ${who}: sent to ${loc}`);
  // next dev answers pages with its own "no-store, must-revalidate"; next start with "private, ... no-store".
  const cc = headers["cache-control"] ?? "";
  if (!cc.includes("no-store")) failures.push(`${path} as ${who}: cache-control "${cc}"`);
}

test.describe("error boundary", () => {
  test("server_error scenario renders error boundary", async () => {
    const ctx: APIRequestContext = await pwRequest.newContext({ baseURL: BASE_URL });
    try {
      await setScenarios(ctx, ["server_error"]);
      for (const path of ["/companies", "/companies/mara-structures", "/engineers/amina-otieno", "/pricing", "/contact?topic=report&job=electrical-design-engineer-savanna-grid", "/sitemap.xml"]) {
        const res = await ctx.get(path, { maxRedirects: 0 });
        expect(res.status(), path).toBe(500);
      }
      // A 404 must not become a 500 because the header could not read the user.
      expect((await ctx.get("/no-such-page", { maxRedirects: 0 })).status()).toBe(404);
    } finally {
      await setScenarios(ctx, []);
      await ctx.dispose();
    }
  });

  test("the error boundary is the public shell with Try again and a way home", async ({ page }) => {
    await setScenarios(page, ["server_error"]);
    try {
      await page.goto("/companies");
      await expect(page.getByRole("heading", { level: 1, name: "Something went wrong" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
      await expect(page.locator("main").getByRole("link", { name: "Home" })).toHaveAttribute("href", "/");
      await expect(page.getByRole("banner")).toBeVisible();
    } finally {
      await setScenarios(page, []);
    }
  });
});

test("429 and maintenance carry Retry-After", async () => {
  const ctx = await pwRequest.newContext({ baseURL: BASE_URL });
  try {
    for (const [path, status] of [["/too-many-requests", 429], ["/maintenance", 503]] as const) {
      const res = await ctx.get(path, { maxRedirects: 0 });
      expect(res.status()).toBe(status);
      expect(Number(res.headers()["retry-after"])).toBeGreaterThan(0);
    }
  } finally {
    await ctx.dispose();
  }
});
