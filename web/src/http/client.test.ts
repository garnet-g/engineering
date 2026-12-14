// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { API_TIMEOUT_MS, ApiError, ApiTimeoutError, apiFetch } from "./client";

const BASE = "https://api.example.test";
let signals: (AbortSignal | undefined)[];

/** A backend that never answers, but gives up when the request is aborted (as real fetch does). */
function hangingFetch() {
  return vi.fn((_url: string, init: RequestInit) => {
    signals.push(init.signal ?? undefined);
    return new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(init.signal!.reason ?? new DOMException("Aborted", "AbortError")));
    });
  });
}

beforeEach(() => {
  signals = [];
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("apiFetch timeout", () => {
  it("defaults to 8 seconds", () => {
    expect(API_TIMEOUT_MS).toBe(8000);
  });

  it("aborts a request that takes longer than 8 s with ApiTimeoutError", async () => {
    vi.stubGlobal("fetch", hangingFetch());
    const p = apiFetch("/slow", { baseUrl: BASE });
    const settled = expect(p).rejects.toBeInstanceOf(ApiTimeoutError);
    await vi.advanceTimersByTimeAsync(7999);
    expect(signals[0]!.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    await settled;
    expect(signals[0]!.aborted).toBe(true);
  });

  it("the timeout can be set per call", async () => {
    vi.stubGlobal("fetch", hangingFetch());
    const p = apiFetch("/slow", { baseUrl: BASE, timeoutMs: 1500 });
    const settled = expect(p).rejects.toMatchObject({ name: "ApiTimeoutError", timeoutMs: 1500 });
    await vi.advanceTimersByTimeAsync(1500);
    await settled;
  });

  it("a timely answer is returned and the timer is cleared", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 })));
    await expect(apiFetch("/fast", { baseUrl: BASE })).resolves.toEqual({ ok: 1 });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a body that stalls after the headers also times out", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init: RequestInit) => {
        const body = new ReadableStream({
          start(controller) {
            init.signal?.addEventListener("abort", () => controller.error(init.signal!.reason));
          },
        });
        return new Response(body, { status: 200 });
      }),
    );
    const p = apiFetch("/stall", { baseUrl: BASE, timeoutMs: 100 });
    const settled = expect(p).rejects.toBeInstanceOf(ApiTimeoutError);
    await vi.advanceTimersByTimeAsync(100);
    await settled;
  });

  it("HTTP errors are still ApiError, not timeouts", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 500 })));
    await expect(apiFetch("/x", { baseUrl: BASE })).rejects.toBeInstanceOf(ApiError);
  });
});
