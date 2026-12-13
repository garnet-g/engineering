import { describe, expect, it } from "vitest";
import { createMockServices } from "@/mock";
import { ENDPOINTS } from "./endpoints";
import type { Services } from "./services";

function methodsOf(obj: object): string[] {
  const out = new Set<string>();
  for (let p = Object.getPrototypeOf(obj); p && p !== Object.prototype; p = Object.getPrototypeOf(p)) {
    for (const k of Object.getOwnPropertyNames(p)) {
      if (k !== "constructor" && typeof (obj as Record<string, unknown>)[k] === "function") out.add(k);
    }
  }
  return [...out];
}

describe("endpoints table", () => {
  const services = createMockServices({ flags: new Set(), now: () => new Date() });

  it("every mock service method has an endpoint row", () => {
    const missing: string[] = [];
    for (const [name, svc] of Object.entries(services) as [keyof Services, object][]) {
      for (const m of methodsOf(svc)) {
        if (!ENDPOINTS.some((e) => e.service === name && e.method === m)) missing.push(`${name}.${m}`);
      }
    }
    expect(missing).toEqual([]);
  });

  it("has no duplicate rows", () => {
    const keys = ENDPOINTS.map((e) => `${e.service}.${e.method}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("every row names a real service", () => {
    const names = Object.keys(services);
    for (const e of ENDPOINTS) expect(names).toContain(e.service);
  });
});
