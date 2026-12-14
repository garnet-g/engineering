import "server-only";

export type FixedWindowOptions = {
  /** Hits allowed per key in one window. */
  max: number;
  /** Window length in ms; it starts at a key's first hit. */
  windowMs: number;
  /** Clock in ms (injectable for tests). */
  now: () => number;
  /** Keys tracked at once; when full the oldest is evicted (never the whole map). Default 10 000. */
  maxTracked?: number;
};

export type FixedWindowResult = { allowed: true } | { allowed: false; retryAfter: number };

type Entry = { count: number; startedAt: number };

/**
 * Fixed-window counter per key, in process memory: `max` hits per `windowMs` from the key's first
 * hit; further hits are refused (and not counted) until the window ends. `retryAfter` is whole
 * seconds left. Used by public Server Actions in both service modes (frontend protection).
 */
export class FixedWindowLimiter {
  private readonly entries = new Map<string, Entry>(); // insertion order = oldest first
  private readonly maxTracked: number;

  constructor(private readonly opts: FixedWindowOptions) {
    this.maxTracked = Math.max(1, opts.maxTracked ?? 10_000);
  }

  /** Count one hit for `key` if the window has room. */
  hit(key: string): FixedWindowResult {
    const now = this.opts.now();
    let e = this.entries.get(key);
    if (e && now - e.startedAt >= this.opts.windowMs) {
      this.entries.delete(key);
      e = undefined;
    }
    if (!e) {
      while (this.entries.size >= this.maxTracked) this.entries.delete(this.entries.keys().next().value as string);
      e = { count: 0, startedAt: now };
      this.entries.set(key, e);
    }
    if (e.count >= this.opts.max) {
      return { allowed: false, retryAfter: Math.max(1, Math.ceil((e.startedAt + this.opts.windowMs - now) / 1000)) };
    }
    e.count += 1;
    return { allowed: true };
  }

  /** Tracked keys, oldest first (tests and diagnostics). */
  keys(): string[] {
    return [...this.entries.keys()];
  }
}
