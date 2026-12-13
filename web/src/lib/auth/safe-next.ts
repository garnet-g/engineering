// No "server-only" here: fetchJson (client) passes 401 login targets through safeNext too.
import { href } from "@/lib/routes";

export const MAX_NEXT_LENGTH = 2048;

// What Python's str.isprintable() refuses: controls (C0, C1, DEL), format characters, surrogates,
// private use, unassigned code points, line and paragraph separators, and every space but U+0020.
const NOT_PRINTABLE = /[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}\p{Zl}\p{Zp}]|(?! )\p{Zs}/u;
const ESCAPES = /(?:%[0-9a-fA-F]{2})+/g;
const utf8 = new TextDecoder("utf-8"); // not fatal: invalid bytes become U+FFFD, like Python's unquote

/** Python's urllib.parse.unquote: decode %XX runs as UTF-8, leave malformed escapes as they are. */
function unquote(s: string): string {
  return s.replace(ESCAPES, (run) => {
    const bytes = new Uint8Array(run.length / 3);
    for (let i = 0; i < bytes.length; i++) bytes[i] = parseInt(run.slice(i * 3 + 1, i * 3 + 3), 16);
    return utf8.decode(bytes);
  });
}

/** One leading "/" (not "//"), no backslash, printable only. Such a value has no scheme or host. */
function isLocalPath(v: string): boolean {
  return v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") && !NOT_PRINTABLE.test(v);
}

/**
 * `target` if it is a relative path on this site, else `fallback`. Port of `safe_next` in
 * frontend/app/guards.py: a non-empty string of at most 2048 characters, a single leading "/"
 * (not "//" or "/\"), no backslash, no scheme or host, printable characters only, and all of that
 * still true after each of up to three rounds of percent-decoding (so "/%2F%2Fevil.com" and
 * "/%252F%252Fevil.com" are refused). Returns the original value, never the decoded one.
 */
export function safeNext(target: unknown, fallback: string): string {
  if (typeof target !== "string" || !target || target.length > MAX_NEXT_LENGTH) return fallback;
  let decoded = target;
  for (let i = 0; i < 3; i++) {
    if (!isLocalPath(decoded)) return fallback;
    const once = unquote(decoded);
    if (once === decoded) return target;
    decoded = once;
  }
  return isLocalPath(decoded) ? target : fallback;
}

/** `/login?next=<path>`, with `next` passed through safeNext (fallback "/"). */
export function loginUrl(next: string): string {
  return href("auth.login", {}, { next: safeNext(next, "/") });
}

/**
 * Path and query of an absolute http(s) URL on `host` (as in the Host header), else null. Used for
 * Referer-derived return targets; the result still goes through safeNext.
 */
export function sameSitePath(url: unknown, host: string | null | undefined): string | null {
  if (typeof url !== "string" || !url || !host) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password || u.host !== host.toLowerCase()) return null;
  return u.pathname + u.search;
}
