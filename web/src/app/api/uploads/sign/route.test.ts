// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMockCookies, setMockHeaders } from "../../../../../test/next-mocks";
import { sessionCookieFor } from "../../../../../test/session";
import { MAX_UPLOAD_BYTES, UPLOAD_KEY_PATTERN } from "@/contracts/uploads";
import { resetPublicActionLimits, USER_ACTION_LIMITS } from "@/lib/auth/guards";
import { resetStore } from "@/mock/store";
import { POST } from "./route";

const ORIGIN = "http://localhost:3000";
const PDF = { kind: "cv", filename: "My CV.pdf", size: 120_000, contentType: "application/pdf" };

let csrf = "";

async function signIn(account: Parameters<typeof sessionCookieFor>[0] = "engineer") {
  const s = await sessionCookieFor(account);
  setMockCookies(s.jar);
  csrf = s.data.csrf!;
}

function req(body: unknown, headers: Record<string, string> = {}) {
  const h = { host: "localhost:3000", origin: ORIGIN, "content-type": "application/json", "x-csrf-token": csrf, ...headers };
  setMockHeaders(h);
  return new Request(`${ORIGIN}/api/uploads/sign`, { method: "POST", headers: h, body: typeof body === "string" ? body : JSON.stringify(body) });
}

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  resetPublicActionLimits();
  setMockCookies({});
  csrf = "";
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/uploads/sign", () => {
  it("signs a PDF CV for an engineer: a random key, never the file name", async () => {
    await signIn();
    const res = await POST(req(PDF));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toContain("no-store");
    const body = await res.json();
    expect(body.key).toMatch(UPLOAD_KEY_PATTERN);
    expect(body.key).not.toMatch(/cv/i);
    expect(body.url).toBe(`/api/mock-upload/${body.key}`);
    expect(body.url).not.toContain("My");
    expect(body.fields).toEqual({ "content-type": "application/pdf" });
  });

  it("two signs of the same file get different keys", async () => {
    await signIn();
    const a = await (await POST(req(PDF))).json();
    const b = await (await POST(req(PDF))).json();
    expect(a.key).not.toBe(b.key);
  });

  it.each([
    ["an exe", { ...PDF, filename: "setup.exe", contentType: "application/x-msdownload" }],
    ["an exe named .pdf with a foreign type", { ...PDF, filename: "cv.pdf", contentType: "application/x-msdownload" }],
    ["an svg", { kind: "certificate", filename: "badge.svg", size: 900, contentType: "image/svg+xml" }],
    ["an html file", { kind: "certificate", filename: "page.html", size: 900, contentType: "text/html" }],
    ["an image as a cv", { ...PDF, filename: "cv.png", contentType: "image/png" }],
    ["a png claiming pdf type", { kind: "certificate", filename: "scan.png", size: 900, contentType: "application/pdf" }],
    ["oversize", { ...PDF, size: MAX_UPLOAD_BYTES + 1 }],
    ["empty", { ...PDF, size: 0 }],
    ["an unknown kind", { ...PDF, kind: "script" }],
    ["a logo from an engineer", { kind: "logo", filename: "logo.png", size: 900, contentType: "image/png" }],
    ["a fractional size", { ...PDF, size: 1.5 }],
  ])("sign rejects exe and oversize: %s is 422 with no key", async (_label, body) => {
    await signIn();
    const res = await POST(req(body));
    expect(res.status).toBe(422);
    const json = await res.json();
    expect(typeof json.error).toBe("string");
    expect(json).not.toHaveProperty("key");
    expect(json).not.toHaveProperty("url");
  });

  it("rejects a body that is not JSON, or too long", async () => {
    await signIn();
    expect((await POST(req("{not json"))).status).toBe(422);
    expect((await POST(req({ ...PDF, filename: `${"a".repeat(3000)}.pdf` }))).status).toBe(422);
  });

  it("sign rejects foreign origin and missing csrf (403)", async () => {
    await signIn();
    expect((await POST(req(PDF, { origin: "https://evil.example" }))).status).toBe(403);
    const noOrigin = req(PDF);
    const h = new Headers(noOrigin.headers);
    h.delete("origin");
    expect((await POST(new Request(noOrigin.url, { method: "POST", headers: h, body: JSON.stringify(PDF) }))).status).toBe(403);
    expect((await POST(req(PDF, { "x-csrf-token": "" }))).status).toBe(403);
    expect((await POST(req(PDF, { "x-csrf-token": "x".repeat(csrf.length) }))).status).toBe(403);
  });

  it("sign returns 401 login json when signed out, with next set to the page it came from", async () => {
    const res = await POST(req(PDF, { referer: `${ORIGIN}/me/profile/preferences` }));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ login: "/login?next=%2Fme%2Fprofile%2Fpreferences" });
  });

  it("a foreign Referer never becomes next", async () => {
    const res = await POST(req(PDF, { referer: "https://evil.example/x" }));
    expect(await res.json()).toEqual({ login: "/login?next=%2F" });
  });

  it("limits signing per user", async () => {
    await signIn();
    for (let i = 0; i < USER_ACTION_LIMITS.uploadSign.max; i++) expect((await POST(req(PDF))).status).toBe(200);
    const res = await POST(req(PDF));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    // Another user is not affected.
    await signIn("employer_owner");
    expect((await POST(req({ kind: "logo", filename: "logo.webp", size: 900, contentType: "image/webp" }))).status).toBe(200);
  });
});
