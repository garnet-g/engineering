import "server-only";

export type RateLimitOptions = {
  /** Failures within `windowMs` that start a lockout. */
  max: number;
  /** How long a failure counts, in ms. */
  windowMs: number;
  /** Clock in ms (injectable for tests). */
  now: () => number;
  /** How long a lockout lasts, in ms. Default 60 s (the Flask mock's RETRY_AFTER). */
  lockMs?: number;
  /** Keys tracked at once; when full the oldest entry is evicted (never the whole map). Default 10 000. */
  maxTracked?: number;
};

export type RateLimitState = { limited: boolean; retryAfter: number };

type Entry = { count: number; firstAt: number; lockedUntil: number | null };

/**
 * Failed sign-in counter per identifier (mock host). `max` failures within `windowMs` lock the key
 * for `lockMs`; `retryAfter` is the whole seconds left. Entries expire (window passed, lockout over)
 * and memory is bounded: when `maxTracked` keys are held, the oldest is dropped first.
 */
export class RateLimiter {
  private readonly entries = new Map<string, Entry>(); // insertion order = oldest first
  private readonly lockMs: number;
  private readonly maxTracked: number;

  constructor(private readonly opts: RateLimitOptions) {
    this.lockMs = opts.lockMs ?? 60_000;
    this.maxTracked = Math.max(1, opts.maxTracked ?? 10_000);
  }

  /** The entry for `key` if it is still current; expired ones are removed. */
  private live(key: string, now: number): Entry | undefined {
    const e = this.entries.get(key);
    if (!e) return undefined;
    const over = e.lockedUntil !== null ? now >= e.lockedUntil : now - e.firstAt >= this.opts.windowMs;
    if (over) {
      this.entries.delete(key);
      return undefined;
    }
    return e;
  }

  private state(e: Entry | undefined, now: number): RateLimitState {
    if (!e || e.lockedUntil === null) return { limited: false, retryAfter: 0 };
    return { limited: true, retryAfter: Math.max(1, Math.ceil((e.lockedUntil - now) / 1000)) };
  }

  /** Whether `key` is locked now, without recording anything. */
  check(key: string): RateLimitState {
    const now = this.opts.now();
    return this.state(this.live(key, now), now);
  }

  /** Record one failure for `key`. A hit during a lockout does not extend it. */
  hit(key: string): RateLimitState {
    const now = this.opts.now();
    let e = this.live(key, now);
    if (e?.lockedUntil != null) return this.state(e, now);
    if (e) {
      this.entries.delete(key); // re-inserted below as the newest
    } else {
      while (this.entries.size >= this.maxTracked) {
        const oldest = this.entries.keys().next().value as string;
        this.entries.delete(oldest);
      }
      e = { count: 0, firstAt: now, lockedUntil: null };
    }
    e.count += 1;
    if (e.count >= this.opts.max) e.lockedUntil = now + this.lockMs;
    this.entries.set(key, e);
    return this.state(e, now);
  }

  /** Forget `key` (a successful sign-in). */
  reset(key: string): void {
    this.entries.delete(key);
  }

  /** Tracked keys, oldest first (tests and diagnostics). */
  keys(): string[] {
    return [...this.entries.keys()];
  }
}
