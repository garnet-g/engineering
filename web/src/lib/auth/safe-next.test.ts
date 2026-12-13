// @vitest-environment node
import { describe, expect, it } from "vitest";
import { loginUrl, MAX_NEXT_LENGTH, safeNext, sameSitePath } from "./safe-next";

// Ported from frontend/tests/test_guards.py HOSTILE, plus Review Focus 1 and the brief's extras.
const HOSTILE: unknown[] = [
  "//evil.com",
  "/\\evil.com",
  "/\\\\evil",
  "https://evil.com",
  "http://evil.com/path",
  "javascript:alert(1)",
  "",
  null,
  undefined,
  42,
  ["/jobs"],
  { toString: () => "/jobs" },
  " /jobs",
  "\t/jobs",
  "/jobs\r\nSet-Cookie: x=1",
  "/%0d%0aSet-Cookie:x",
  "/%2F%2Fevil.com",
  "/%252F%252Fevil.com",
  "/%25252F%25252Fevil.com",
  "/%5Cevil.com",
  "/jobs\\..\\evil",
  "/jobs\x00",
  "/jobs\x7f",
  "jobs",
  "evil.com",
  "/" + "a".repeat(3000),
  "/" + "a".repeat(MAX_NEXT_LENGTH), // 2049 characters
  // C1 controls and Unicode line/paragraph separators, raw and encoded
  "/jobs\x85",
  "/jobs\x9bx",
  "/jobs x",
  "/jobs ",
  "/a b",
  "/%C2%85jobs",
  "/%E2%80%A8jobs",
  // other characters Python's isprintable() refuses: format characters, odd spaces, lone surrogates
  "/jobs​",
  "/jobs﻿",
  "/jobs x",
  "/jobs\ud800",
];

describe("safeNext", () => {
  it.each(HOSTILE.map((v) => [v]))("rejects hostile input %j", (value) => {
    expect(safeNext(value, "/dashboard")).toBe("/dashboard");
  });

  it.each([
    "/jobs?q=a",
    "/",
    "/me/applications",
    "/jobs?q=a&page=2#top",
    "/jobs?q=caf%C3%A9",
    "/jobs?q=a%20b",
    "/jobs?q=a+b",
    "/jobs/%ff", // malformed escapes stay as they are, like Python's unquote
  ])("keeps local path %s unchanged", (value) => {
    expect(safeNext(value, "/dashboard")).toBe(value);
  });

  it("keeps a path of exactly 2048 characters", () => {
    const v = "/" + "a".repeat(MAX_NEXT_LENGTH - 1);
    expect(safeNext(v, "/x")).toBe(v);
  });

  it("returns the original, not the decoded, value", () => {
    expect(safeNext("/jobs?q=%2Fx", "/x")).toBe("/jobs?q=%2Fx");
  });
});

describe("loginUrl", () => {
  it("encodes next and passes it through safeNext", () => {
    expect(loginUrl("/me")).toBe("/login?next=%2Fme");
    expect(loginUrl("/jobs?q=a&page=2")).toBe("/login?next=%2Fjobs%3Fq%3Da%26page%3D2");
    expect(loginUrl("//evil.com")).toBe("/login?next=%2F");
  });
});

describe("sameSitePath", () => {
  it("keeps path and query of a same-host http(s) URL", () => {
    expect(sameSitePath("http://localhost:3000/jobs/x?q=a#frag", "localhost:3000")).toBe("/jobs/x?q=a");
    expect(sameSitePath("https://engineers.example/me", "engineers.example")).toBe("/me");
  });

  it.each([
    ["https://evil.com/jobs", "localhost:3000"],
    ["//evil.com", "localhost:3000"],
    ["javascript:alert(1)", "localhost:3000"],
    ["http://localhost:3001/jobs", "localhost:3000"],
    ["http://evil.com@localhost:3000/", "localhost:3000"],
    ["ftp://localhost:3000/x", "localhost:3000"],
    ["not a url", "localhost:3000"],
    ["", "localhost:3000"],
    [null, "localhost:3000"],
    ["http://localhost:3000/x", null],
  ])("refuses %j for host %j", (url, host) => {
    expect(sameSitePath(url, host)).toBeNull();
  });

  it("leaves hostile paths on the same host to safeNext", () => {
    const p = sameSitePath("http://localhost:3000//evil.com", "localhost:3000");
    expect(safeNext(p, "/")).toBe("/");
  });
});
