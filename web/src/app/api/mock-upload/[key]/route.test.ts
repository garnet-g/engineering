// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setMockCookies, setMockHeaders } from "../../../../../test/next-mocks";
import { sessionCookieFor } from "../../../../../test/session";
import { MockUploadService, SIGN_TTL_MS } from "@/mock/services/uploads";
import { resetStore } from "@/mock/store";
import { createMockServices } from "@/mock";
import { GET, PUT } from "./route";

const ORIGIN = "http://localhost:3000";
const ctx = { flags: new Set<never>(), now: () => new Date() };
const PDF_BYTES = new TextEncoder().encode("%PDF-1.7\n%test file\n%%EOF\n");
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70]);
const WEBP_BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50]);

type Account = Parameters<typeof sessionCookieFor>[0];
const users: Record<string, string> = { engineer: "u-eng-wanjiru", employer_owner: "u-emp-otieno" };
let csrf = "";

async function signIn(account: Account = "engineer") {
  const s = await sessionCookieFor(account);
  setMockCookies(s.jar);
  csrf = s.data.csrf!;
}

async function sign(kind: string, filename: string, contentType: string, size: number, account: Account = "engineer") {
  const r = await new MockUploadService(ctx).sign(users[account]!, { kind: kind as never, filename, size, contentType });
  if ("error" in r) throw new Error(r.error);
  return r.key;
}

function put(key: string, bytes: Uint8Array, headers: Record<string, string> = {}) {
  const h = { host: "localhost:3000", origin: ORIGIN, "x-csrf-token": csrf, "content-type": "application/pdf", ...headers };
  setMockHeaders(h);
  return PUT(new Request(`${ORIGIN}/api/mock-upload/${key}`, { method: "PUT", headers: h, body: new Uint8Array(bytes) }), { params: Promise.resolve({ key }) });
}

function get(url: string) {
  setMockHeaders({ host: "localhost:3000" });
  const u = new URL(url, ORIGIN);
  const key = u.pathname.split("/").pop()!;
  return GET(new Request(u), { params: Promise.resolve({ key }) });
}

beforeEach(async () => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  await signIn();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe("PUT /api/mock-upload/[key]", () => {
  it("stores a real PDF once, for the user it was signed for", async () => {
    const key = await sign("cv", "cv.pdf", "application/pdf", PDF_BYTES.length);
    const res = await put(key, PDF_BYTES);
    expect(res.status).toBe(200);
    expect(await createMockServices(ctx).uploads.get(key, "u-eng-wanjiru")).toMatchObject({ key, kind: "cv", name: "cv.pdf", contentType: "application/pdf" });
  });

  it.each([
    ["png", "image/png", PNG_BYTES],
    ["jpg", "image/jpeg", JPEG_BYTES],
    ["webp", "image/webp", WEBP_BYTES],
  ])("accepts a real %s certificate", async (ext, type, bytes) => {
    const key = await sign("certificate", `scan.${ext}`, type, bytes.length);
    expect((await put(key, bytes, { "content-type": type })).status).toBe(200);
  });

  it("refuses bytes that are not the signed type (magic bytes), and the key is spent", async () => {
    const html = new TextEncoder().encode("<html><script>alert(1)</script>");
    const key = await sign("cv", "cv.pdf", "application/pdf", html.length);
    const res = await put(key, html);
    expect(res.status).toBe(422);
    expect(await createMockServices(ctx).uploads.get(key, "u-eng-wanjiru")).toBeNull();
    expect((await put(key, PDF_BYTES)).status).toBe(409);
  });

  it("refuses a PNG sent under a key signed for a PDF", async () => {
    const key = await sign("certificate", "c.pdf", "application/pdf", PNG_BYTES.length);
    expect((await put(key, PNG_BYTES)).status).toBe(422);
  });

  it("refuses a body bigger or smaller than signed", async () => {
    const key = await sign("cv", "cv.pdf", "application/pdf", PDF_BYTES.length - 2);
    expect((await put(key, PDF_BYTES)).status).toBe(413);
    const key2 = await sign("cv", "cv.pdf", "application/pdf", PDF_BYTES.length + 50);
    expect((await put(key2, PDF_BYTES)).status).toBe(413);
  });

  it("refuses a declared length over 10 MB without reading it", async () => {
    const key = await sign("cv", "cv.pdf", "application/pdf", PDF_BYTES.length);
    expect((await put(key, PDF_BYTES, { "content-length": String(11 * 1024 * 1024) })).status).toBe(413);
  });

  it("a key cannot be reused", async () => {
    const key = await sign("cv", "cv.pdf", "application/pdf", PDF_BYTES.length);
    expect((await put(key, PDF_BYTES)).status).toBe(200);
    expect((await put(key, PDF_BYTES)).status).toBe(404); // spent and stored: no pending upload any more
  });

  it("someone else's key is 404, and stays usable by its owner", async () => {
    const key = await sign("cv", "cv.pdf", "application/pdf", PDF_BYTES.length);
    await signIn("employer_owner");
    expect((await put(key, PDF_BYTES)).status).toBe(404);
    await signIn("engineer");
    expect((await put(key, PDF_BYTES)).status).toBe(200);
  });

  it("an expired key is refused", async () => {
    const key = await sign("cv", "cv.pdf", "application/pdf", PDF_BYTES.length);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + SIGN_TTL_MS + 1000);
    expect((await put(key, PDF_BYTES)).status).toBe(410);
  });

  it("an unknown or malformed key is 404", async () => {
    expect((await put("up_" + "x".repeat(32), PDF_BYTES)).status).toBe(404);
    expect((await put("../../etc/passwd", PDF_BYTES)).status).toBe(404);
  });

  it("needs same origin, a session and the CSRF token", async () => {
    const key = await sign("cv", "cv.pdf", "application/pdf", PDF_BYTES.length);
    expect((await put(key, PDF_BYTES, { origin: "https://evil.example" })).status).toBe(403);
    expect((await put(key, PDF_BYTES, { "x-csrf-token": "nope" })).status).toBe(403);
    setMockCookies({});
    const res = await put(key, PDF_BYTES, { referer: `${ORIGIN}/me/profile/preferences` });
    expect(res.status).toBe(401);
    expect((await res.json()).login).toBe("/login?next=%2Fme%2Fprofile%2Fpreferences");
  });

  it("does not exist with real services", async () => {
    const key = await sign("cv", "cv.pdf", "application/pdf", PDF_BYTES.length);
    vi.stubEnv("SERVICES", "http");
    expect((await put(key, PDF_BYTES)).status).toBe(404);
    expect((await get(`/api/mock-upload/${key}`)).status).toBe(404);
  });
});

describe("GET /api/mock-upload/[key] (signedUrl links)", () => {
  async function stored() {
    const key = await sign("cv", "My \"CV\".pdf", "application/pdf", PDF_BYTES.length);
    await put(key, PDF_BYTES, { "content-type": "text/html" });
    return key;
  }

  it("serves the owner's file as a download, with the stored type and nosniff", async () => {
    const key = await stored();
    const url = (await createMockServices(ctx).uploads.signedUrl(key, "u-eng-wanjiru"))!;
    const res = await get(url);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("application/pdf");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename="My CV.pdf"; filename\*=UTF-8''My%20CV.pdf$/);
    expect(res.headers.get("cache-control")).toContain("no-store");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(PDF_BYTES);
  });

  it("signedUrl refuses anyone but the owner (IDOR)", async () => {
    const key = await stored();
    const uploads = createMockServices(ctx).uploads;
    expect(await uploads.signedUrl(key, "u-emp-otieno")).toBeNull();
    expect(await uploads.signedUrl(key, "u-eng-amina")).toBeNull();
    expect(await uploads.get(key, "u-emp-otieno")).toBeNull();
  });

  it("a link opened by another signed-in user, tampered or expired is 404", async () => {
    const key = await stored();
    const url = (await createMockServices(ctx).uploads.signedUrl(key, "u-eng-wanjiru"))!;
    await signIn("employer_owner");
    expect((await get(url)).status).toBe(404);
    await signIn("engineer");
    expect((await get(url.replace(/sig=[^&]+/, "sig=AAAA"))).status).toBe(404);
    expect((await get(`/api/mock-upload/${key}`)).status).toBe(404);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.now() + 11 * 60_000);
    expect((await get(url)).status).toBe(404);
  });

  it("signed out, a link is 404", async () => {
    const key = await stored();
    const url = (await createMockServices(ctx).uploads.signedUrl(key, "u-eng-wanjiru"))!;
    setMockCookies({});
    expect((await get(url)).status).toBe(404);
  });
});
