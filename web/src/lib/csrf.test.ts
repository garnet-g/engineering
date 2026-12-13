// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertCsrf, assertSameOrigin, HttpError, isSameOrigin } from "./csrf";

const post = (headers: Record<string, string>, url = "http://localhost:3000/api/uploads/sign") =>
  new Request(url, { method: "POST", headers });

function status(fn: () => void): number | null {
  try {
    fn();
    return null;
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    throw e;
  }
}

afterEach(() => vi.unstubAllEnvs());

describe("assertSameOrigin", () => {
  it("accepts the site's own origin", () => {
    expect(status(() => assertSameOrigin(post({ host: "localhost:3000", origin: "http://localhost:3000" })))).toBeNull();
  });

  it.each([
    ["https://evil.com"],
    ["http://localhost:3001"],
    ["http://localhost:3000.evil.com"],
    ["null"],
    ["not a url"],
  ])("assertSameOrigin rejects foreign Origin %s", (origin) => {
    expect(status(() => assertSameOrigin(post({ host: "localhost:3000", origin })))).toBe(403);
  });

  it("rejects a missing Origin", () => {
    expect(status(() => assertSameOrigin(post({ host: "localhost:3000" })))).toBe(403);
  });

  it("uses x-forwarded-host when a proxy sets it", () => {
    expect(isSameOrigin(post({ host: "internal:3000", "x-forwarded-host": "engineers.example", origin: "https://engineers.example" }))).toBe(true);
    expect(isSameOrigin(post({ host: "internal:3000", "x-forwarded-host": "engineers.example", origin: "http://internal:3000" }))).toBe(false);
  });

  it("accepts origins listed in ALLOWED_ORIGINS only", () => {
    vi.stubEnv("ALLOWED_ORIGINS", "admin.engineers.example, other.example");
    expect(isSameOrigin(post({ host: "localhost:3000", origin: "https://admin.engineers.example" }))).toBe(true);
    expect(isSameOrigin(post({ host: "localhost:3000", origin: "https://evil.example" }))).toBe(false);
  });
});

describe("assertCsrf", () => {
  const session = { csrf: "a".repeat(32) };

  it("accepts the session's token", () => {
    expect(status(() => assertCsrf(post({ "x-csrf-token": "a".repeat(32) }), session))).toBeNull();
  });

  it("assertCsrf rejects missing and wrong token", () => {
    expect(status(() => assertCsrf(post({}), session))).toBe(403);
    expect(status(() => assertCsrf(post({ "x-csrf-token": "" }), session))).toBe(403);
    expect(status(() => assertCsrf(post({ "x-csrf-token": "b".repeat(32) }), session))).toBe(403);
    expect(status(() => assertCsrf(post({ "x-csrf-token": "a".repeat(31) }), session))).toBe(403);
  });

  it("rejects when the session has no token (expired or anonymous), even with an empty header", () => {
    expect(status(() => assertCsrf(post({ "x-csrf-token": "" }), {}))).toBe(403);
    expect(status(() => assertCsrf(post({ "x-csrf-token": "undefined" }), {}))).toBe(403);
  });
});
