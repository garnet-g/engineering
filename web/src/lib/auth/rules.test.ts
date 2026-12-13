// @vitest-environment node
import { describe, expect, it } from "vitest";
import type { AdminPermission, CurrentUser } from "@/contracts/auth";
import { evaluate, matchRule, normalisePath, ROUTE_RULES } from "./rules";

function user(over: Partial<CurrentUser>): CurrentUser {
  return {
    id: "u",
    name: "U",
    initials: "U",
    avatarUrl: null,
    role: "engineer",
    emailVerified: true,
    phoneVerified: true,
    company: null,
    companyRole: null,
    plan: "free",
    permissions: [],
    unreadNotifications: 0,
    unreadMessages: 0,
    ...over,
  };
}

const engineer = user({ role: "engineer" });
const employer = user({ role: "employer", companyRole: "viewer" });
const partner = user({ role: "partner" });
const admin = (permissions: AdminPermission[]) => user({ role: "admin", permissions });
const env = { mock: true };

describe("ROUTE_RULES", () => {
  it("covers the delta 5 table", () => {
    expect(ROUTE_RULES.map((r) => r.prefix)).toEqual([
      "/dev",
      "/me",
      "/employer",
      "/admin/verification",
      "/admin/moderation",
      "/admin/users",
      "/admin/content",
      "/admin/audit-log",
      "/admin",
      "/jobs/*/apply",
    ]);
  });
});

describe("matchRule", () => {
  it.each([
    ["/me", "/me"],
    ["/me/", "/me"],
    ["/me/saved", "/me"],
    ["/employer/jobs/1/applicants", "/employer"],
    ["/admin", "/admin"],
    ["/admin/verification/5", "/admin/verification"],
    ["/admin/audit-log", "/admin/audit-log"],
    ["/jobs/some-role/apply", "/jobs/*/apply"],
    ["/dev", "/dev"],
    ["/dev/styleguide", "/dev"],
    // case, encoding and duplicate slashes never slip past a rule
    ["/ME", "/me"],
    ["/%6De", "/me"],
    ["/%6d%65/saved", "/me"],
    ["//me", "/me"],
    ["/Admin/Verification", "/admin/verification"],
    ["/jobs/x/APPLY", "/jobs/*/apply"],
  ])("%s -> %s", (path, prefix) => {
    expect(matchRule(path)?.prefix).toBe(prefix);
  });

  it.each(["/", "/jobs", "/jobs/x", "/meet", "/employers", "/administrator", "/developer", "/jobs/x/apply/extra", "/forbidden"])(
    "%s has no rule",
    (path) => {
      expect(matchRule(path)).toBeNull();
    },
  );

  it("normalisePath survives malformed escapes", () => {
    expect(normalisePath("/%E0%A4/me")).toBe("/%e0%a4/me");
    expect(normalisePath("/a//b/")).toBe("/a/b/");
  });
});

describe("evaluate", () => {
  const rule = (p: string) => matchRule(p)!.check;

  it("anonymous goes to login on every guarded area except /dev", () => {
    for (const p of ["/me", "/employer", "/admin", "/admin/verification", "/jobs/x/apply"]) {
      expect(evaluate(rule(p), null, env)).toBe("login");
    }
  });

  it("/dev is allowed in mock mode and 404 otherwise, for anyone", () => {
    expect(evaluate(rule("/dev"), null, { mock: true })).toBe("allow");
    expect(evaluate(rule("/dev"), admin(["verify"]), { mock: false })).toBe("notfound");
    expect(evaluate(rule("/dev"), null, { mock: false })).toBe("notfound");
  });

  it("roles", () => {
    expect(evaluate(rule("/me"), engineer, env)).toBe("allow");
    expect(evaluate(rule("/me"), employer, env)).toBe("forbidden");
    expect(evaluate(rule("/employer"), employer, env)).toBe("allow");
    expect(evaluate(rule("/employer"), engineer, env)).toBe("forbidden");
    expect(evaluate(rule("/employer"), partner, env)).toBe("forbidden");
    expect(evaluate(rule("/jobs/x/apply"), engineer, env)).toBe("allow");
    expect(evaluate(rule("/jobs/x/apply"), employer, env)).toBe("forbidden");
  });

  it("admin needs any permission for /admin and the named one for each section", () => {
    expect(evaluate(rule("/admin"), admin(["audit"]), env)).toBe("allow");
    expect(evaluate(rule("/admin"), admin([]), env)).toBe("forbidden");
    expect(evaluate(rule("/admin"), engineer, env)).toBe("forbidden");
    expect(evaluate(rule("/admin/verification"), admin(["audit"]), env)).toBe("forbidden");
    expect(evaluate(rule("/admin/verification"), admin(["verify"]), env)).toBe("allow");
    expect(evaluate(rule("/admin/audit-log"), admin(["audit"]), env)).toBe("allow");
    // a non-admin holding a permission string still fails closed
    expect(evaluate(rule("/admin/users"), user({ role: "employer", permissions: ["users"] }), env)).toBe("forbidden");
  });
});
