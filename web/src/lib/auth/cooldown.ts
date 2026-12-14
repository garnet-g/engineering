import "server-only";
import { FixedWindowLimiter } from "@/lib/rate-limit";

/** Seconds between two "send me another link / code" requests for one account. Matches ResendCountdown. */
export const RESEND_COOLDOWN_S = 60;

type G = typeof globalThis & { __ecCooldown?: FixedWindowLimiter };

function limiter(): FixedWindowLimiter {
  const g = globalThis as G;
  g.__ecCooldown ??= new FixedWindowLimiter({ max: 1, windowMs: RESEND_COOLDOWN_S * 1000, now: () => Date.now() });
  return g.__ecCooldown;
}

/**
 * One send per RESEND_COOLDOWN_S for `key` (e.g. "email:<user id>"). The countdown on the page is a
 * courtesy; this is the rule. Returns the seconds left when refused.
 */
export function takeCooldown(key: string): { ok: true } | { ok: false; retryAfter: number } {
  const r = limiter().hit(key);
  return r.allowed ? { ok: true } : { ok: false, retryAfter: r.retryAfter };
}

/** Forget every cooldown (tests). */
export function resetCooldowns(): void {
  delete (globalThis as G).__ecCooldown;
}
