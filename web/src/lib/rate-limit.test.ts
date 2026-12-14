// @vitest-environment node
import { describe, expect, it } from "vitest";
import { FixedWindowLimiter } from "./rate-limit";

const MIN = 60_000;

describe("FixedWindowLimiter", () => {
  it("allows max hits per window, refuses the next with the seconds left, then lifts", () => {
    let t = 1_000_000;
    const lim = new FixedWindowLimiter({ max: 5, windowMs: 10 * MIN, now: () => t });
    for (let i = 0; i < 5; i++) expect(lim.hit("a").allowed).toBe(true);
    t += 4 * MIN;
    expect(lim.hit("a")).toEqual({ allowed: false, retryAfter: 6 * 60 });
    expect(lim.hit("b").allowed).toBe(true); // keys are separate
    t += 6 * MIN; // the window that started at the first hit is over
    expect(lim.hit("a").allowed).toBe(true);
  });

  it("refused hits do not extend the window", () => {
    let t = 0;
    const lim = new FixedWindowLimiter({ max: 1, windowMs: MIN, now: () => t });
    lim.hit("a");
    t = 30_000;
    lim.hit("a");
    lim.hit("a");
    t = MIN;
    expect(lim.hit("a").allowed).toBe(true);
  });

  it("bounds memory by evicting the oldest key", () => {
    const lim = new FixedWindowLimiter({ max: 1, windowMs: MIN, now: () => 0, maxTracked: 2 });
    lim.hit("a");
    lim.hit("b");
    lim.hit("c");
    expect(lim.keys()).toEqual(["b", "c"]);
    expect(lim.hit("a").allowed).toBe(true);
  });
});
