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

  it("no two endpoints share a method and path", () => {
    const routes = ENDPOINTS.map((e) => `${e.http} ${e.path.split("?")[0]}`);
    const dupes = routes.filter((r, i) => routes.indexOf(r) !== i);
    expect(dupes).toEqual([]);
  });

  it("no path can be captured by another endpoint's {param} with the same method", () => {
    const isParam = (s: string) => /^\{.+\}$/.test(s);
    const segs = (p: string) => p.split("?")[0]!.split("/").filter(Boolean);
    const clashes: string[] = [];
    for (const a of ENDPOINTS) {
      for (const b of ENDPOINTS) {
        if (a === b || a.http !== b.http) continue;
        const [sa, sb] = [segs(a.path), segs(b.path)];
        if (sa.length !== sb.length) continue;
        // Every position agrees (same static, or either side a param), and somewhere a static
        // segment of `a` meets a param of `b`: a request for `a` could be routed to `b`.
        const compatible = sa.every((s, i) => s === sb[i] || isParam(s) || isParam(sb[i]!));
        const captured = sa.some((s, i) => !isParam(s) && isParam(sb[i]!));
        if (compatible && captured) clashes.push(`${a.http} ${a.path} is captured by ${b.path}`);
      }
    }
    expect(clashes).toEqual([]);
  });

  it("every row names a real service", () => {
    const names = Object.keys(services);
    for (const e of ENDPOINTS) expect(names).toContain(e.service);
  });
});
