import type { AdminPermission, CurrentUser, Role } from "@/contracts/auth";

/** What an area needs. Checked by middleware (first gate); pages and actions check again (guards.ts). */
export type Rule =
  | { kind: "role"; roles: readonly Role[] }
  | { kind: "permission"; permission: AdminPermission }
  | { kind: "anyPermission" }
  | { kind: "mock" };

/** Request header the middleware sets to the path and query it saw (any client value is overwritten). */
export const PATH_HEADER = "x-ec-path";

export type Verdict = "allow" | "login" | "forbidden" | "notfound";

/**
 * Delta 5 table, most specific first. A prefix matches itself and anything below it on a segment
 * boundary; `*` matches exactly one segment (`/jobs/*\/apply` is the apply page only).
 */
export const ROUTE_RULES: readonly { prefix: string; check: Rule }[] = [
  { prefix: "/dev", check: { kind: "mock" } },
  { prefix: "/me", check: { kind: "role", roles: ["engineer"] } },
  { prefix: "/employer", check: { kind: "role", roles: ["employer"] } },
  { prefix: "/admin/verification", check: { kind: "permission", permission: "verify" } },
  { prefix: "/admin/moderation", check: { kind: "permission", permission: "moderate" } },
  { prefix: "/admin/users", check: { kind: "permission", permission: "users" } },
  { prefix: "/admin/content", check: { kind: "permission", permission: "content" } },
  { prefix: "/admin/audit-log", check: { kind: "permission", permission: "audit" } },
  { prefix: "/admin", check: { kind: "anyPermission" } },
  { prefix: "/jobs/*/apply", check: { kind: "role", roles: ["engineer"] } },
];

function decodeSegment(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s; // malformed escape: compare it as written
  }
}

/**
 * The path as rules see it: each segment percent-decoded, lower-cased, repeated slashes collapsed.
 * Errs towards matching a rule (`/%6De`, `/ME` and `//me` all count as `/me`), so a spelling the
 * router might still resolve never slips past a gate.
 */
export function normalisePath(pathname: string): string {
  const decoded = pathname.split("/").map(decodeSegment).join("/");
  return decoded.toLowerCase().replace(/\/{2,}/g, "/");
}

function matches(path: string, prefix: string): boolean {
  const want = prefix.split("/");
  const got = path.split("/");
  if (prefix.includes("*")) {
    // Exact length (ignoring one trailing slash): a pattern names one page, not an area.
    const trimmed = got.at(-1) === "" ? got.slice(0, -1) : got;
    return trimmed.length === want.length && want.every((w, i) => w === "*" || w === trimmed[i]);
  }
  return want.every((w, i) => w === got[i]);
}

/** The rule for this path, or null when the path is open to everyone. */
export function matchRule(pathname: string): { prefix: string; check: Rule } | null {
  const path = normalisePath(pathname);
  return ROUTE_RULES.find((r) => matches(path, r.prefix)) ?? null;
}

/** What to do with `user` (null: anonymous) on an area guarded by `rule`. Fails closed. */
export function evaluate(rule: Rule, user: CurrentUser | null, env: { mock: boolean }): Verdict {
  if (rule.kind === "mock") return env.mock ? "allow" : "notfound";
  if (!user) return "login";
  switch (rule.kind) {
    case "role":
      return rule.roles.includes(user.role) ? "allow" : "forbidden";
    case "permission":
      return user.role === "admin" && user.permissions.includes(rule.permission) ? "allow" : "forbidden";
    case "anyPermission":
      return user.role === "admin" && user.permissions.length > 0 ? "allow" : "forbidden";
    default:
      return "forbidden";
  }
}
