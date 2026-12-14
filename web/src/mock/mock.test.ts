import { beforeEach, describe, expect, it } from "vitest";
import { parseScenarioCookie, SCENARIO_FLAGS } from "./scenarios";
import { getStore, registerSeed, resetStore } from "./store";

describe("scenarios", () => {
  it("has the eight flags", () => {
    expect([...SCENARIO_FLAGS]).toEqual([
      "email_unverified", "phone_unverified", "profile_low", "twofa", "rate_limited", "expired_job", "empty_lists", "server_error",
    ]);
  });

  it("parseScenarioCookie drops unknown flags", () => {
    expect([...parseScenarioCookie("twofa, nope,empty_lists,,twofa")].sort()).toEqual(["empty_lists", "twofa"]);
    expect(parseScenarioCookie(undefined).size).toBe(0);
    expect(parseScenarioCookie("").size).toBe(0);
    expect(parseScenarioCookie("twofa%2Cserver_error").has("server_error")).toBe(true);
  });
});

describe("store", () => {
  beforeEach(() => {
    registerSeed("test.numbers", (s) => {
      s.data["numbers"] = [1, 2, 3];
    });
    resetStore();
  });

  it("is a singleton on globalThis", () => {
    expect(getStore()).toBe(getStore());
    expect((globalThis as { __ecStore?: unknown }).__ecStore).toBe(getStore());
  });

  it("resetStore restores seeded data", () => {
    (getStore().data["numbers"] as number[]).push(4);
    getStore().data["extra"] = true;
    resetStore();
    expect(getStore().data["numbers"]).toEqual([1, 2, 3]);
    expect(getStore().data).not.toHaveProperty("extra");
  });

  it("a seed registered late is applied at once", () => {
    registerSeed("test.late", (s) => {
      s.data["late"] = 1;
    });
    expect(getStore().data["late"]).toBe(1);
  });

  it("registering a seed again (a module evaluated again, as next dev does on each compile) keeps live data", () => {
    (getStore().data["numbers"] as number[]).push(4);
    registerSeed("test.numbers", (s) => {
      s.data["numbers"] = [9];
    });
    expect(getStore().data["numbers"]).toEqual([1, 2, 3, 4]);
    resetStore(); // the new seed is the one a reset uses
    expect(getStore().data["numbers"]).toEqual([9]);
  });
});
