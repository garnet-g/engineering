// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { redirectTarget, setMockCookies, setMockHeaders } from "../../../test/next-mocks";
import { sessionCookieFor } from "../../../test/session";
import { jobsInStore } from "@/mock/services/jobs";
import { getStore, resetStore } from "@/mock/store";
import { toggleSavedAction } from "./actions";

const LIVE_ID = "j-101";

async function signIn(account: Parameters<typeof sessionCookieFor>[0], extra: Record<string, string> = {}) {
  setMockCookies({ ...(await sessionCookieFor(account)).jar, ...extra });
}

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  setMockCookies({});
  setMockHeaders({ host: "localhost:3000", "next-action": "x", referer: "http://localhost:3000/jobs?q=civil" });
});
afterEach(() => vi.unstubAllEnvs());

describe("toggleSavedAction", () => {
  it("toggleSavedAction requires login, and comes back to the page it was used on", async () => {
    expect(await redirectTarget(() => toggleSavedAction(LIVE_ID))).toBe("/login?next=%2Fjobs%3Fq%3Dcivil");
  });

  it("an expired session mid-action goes to login, never fails silently", async () => {
    setMockCookies({ ec_session: "Fe26.2**expired-or-tampered" });
    expect(await redirectTarget(() => toggleSavedAction(LIVE_ID))).toBe("/login?next=%2Fjobs%3Fq%3Dcivil");
  });

  it("non-engineers get the 403 page", async () => {
    await signIn("employer_owner");
    expect(await redirectTarget(() => toggleSavedAction(LIVE_ID))).toBe("/forbidden");
  });

  it("toggles a live job and the state persists in the store", async () => {
    await signIn("engineer");
    const before = jobsInStore(getStore()).find((j) => j.id === LIVE_ID)!;
    expect(before).toBeTruthy();
    const first = await toggleSavedAction(LIVE_ID);
    const second = await toggleSavedAction(LIVE_ID);
    expect(first).toEqual({ saved: true });
    expect(second).toEqual({ saved: false });
  });

  it("returns not_found for draft job", async () => {
    await signIn("engineer");
    const draft = jobsInStore(getStore()).find((j) => j.status === "draft")!;
    expect(await toggleSavedAction(draft.id)).toEqual({ error: "not_found" });
  });

  it.each(["j-nope", "", "x".repeat(5000), 42 as unknown as string, { id: "j-101" } as unknown as string])(
    "returns not_found for unknown or malformed id %j",
    async (id) => {
      await signIn("engineer");
      expect(await toggleSavedAction(id)).toEqual({ error: "not_found" });
    },
  );

  it("returns not_found for an expired job (expired_job scenario)", async () => {
    await signIn("engineer", { dev_scenario: "expired_job" });
    const { SCENARIO_EXPIRED_SLUG } = await import("@/mock/fixtures/jobs");
    const job = jobsInStore(getStore()).find((j) => j.slug === SCENARIO_EXPIRED_SLUG)!;
    expect(await toggleSavedAction(job.id)).toEqual({ error: "not_found" });
  });
});
