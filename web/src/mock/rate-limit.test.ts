// @vitest-environment node
import { describe, expect, it } from "vitest";
import { RateLimiter } from "./rate-limit";

function setup(extra: { maxTracked?: number } = {}) {
  const clock = { t: 1_000_000 };
  const rl = new RateLimiter({ max: 5, windowMs: 900_000, now: () => clock.t, ...extra });
  return { rl, clock };
}

describe("RateLimiter", () => {
  it("rate limiter limits after 5 and expires after window", () => {
    const { rl, clock } = setup();
    for (let i = 1; i < 5; i++) expect(rl.hit("a").limited).toBe(false);
    expect(rl.check("a").limited).toBe(false);
    const fifth = rl.hit("a");
    expect(fifth).toEqual({ limited: true, retryAfter: 60 });
    expect(rl.check("a")).toEqual({ limited: true, retryAfter: 60 });
    clock.t += 30_000;
    expect(rl.check("a")).toEqual({ limited: true, retryAfter: 30 });
    clock.t += 29_500;
    expect(rl.check("a")).toEqual({ limited: true, retryAfter: 1 });
    clock.t += 500;
    expect(rl.check("a")).toEqual({ limited: false, retryAfter: 0 });
  });

  it("starts counting afresh after a lockout lifts", () => {
    const { rl, clock } = setup();
    for (let i = 0; i < 5; i++) rl.hit("a");
    clock.t += 61_000;
    expect(rl.hit("a").limited).toBe(false); // counter restarted at 1
    for (let i = 0; i < 3; i++) expect(rl.hit("a").limited).toBe(false);
    expect(rl.hit("a").limited).toBe(true);
  });

  it("hits during a lockout do not extend it", () => {
    const { rl, clock } = setup();
    for (let i = 0; i < 5; i++) rl.hit("a");
    clock.t += 40_000;
    expect(rl.hit("a")).toEqual({ limited: true, retryAfter: 20 });
    clock.t += 20_000;
    expect(rl.check("a").limited).toBe(false);
  });

  it("failures older than the window are forgotten", () => {
    const { rl, clock } = setup();
    for (let i = 0; i < 4; i++) rl.hit("a");
    clock.t += 900_000;
    expect(rl.hit("a").limited).toBe(false);
    expect(rl.hit("a").limited).toBe(false);
  });

  it("reset clears one key only", () => {
    const { rl } = setup();
    for (let i = 0; i < 5; i++) {
      rl.hit("a");
      rl.hit("b");
    }
    rl.reset("a");
    expect(rl.check("a").limited).toBe(false);
    expect(rl.check("b").limited).toBe(true);
  });

  it("evicts the oldest entry when full, never the whole map", () => {
    const { rl } = setup({ maxTracked: 3 });
    for (let i = 0; i < 5; i++) rl.hit("locked");
    rl.hit("a");
    rl.hit("b"); // at the limit: nothing evicted yet
    expect(rl.check("locked").limited).toBe(true);
    rl.hit("c"); // evicts the oldest entry (the locked one)
    expect(rl.keys()).toEqual(["a", "b", "c"]);
    expect(rl.check("locked").limited).toBe(false);
  });

  it("a repeat hit moves the key to the newest position", () => {
    const { rl } = setup({ maxTracked: 2 });
    rl.hit("a");
    rl.hit("b");
    rl.hit("a");
    rl.hit("c");
    expect(rl.keys()).toEqual(["a", "c"]);
  });
});
