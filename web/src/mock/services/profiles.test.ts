// @vitest-environment node
import { beforeEach, describe, expect, it } from "vitest";
import type { CurrentUser } from "@/contracts/auth";
import { createMockServices } from "@/mock";
import { DEMO_ACCOUNTS, type AccountKey } from "../fixtures/users";
import { EMPLOYERS_HANDLE, HIDDEN_HANDLE, OPEN_HANDLE, OWN_HANDLE } from "../fixtures/profiles";
import { getStore, resetStore } from "../store";
import { profilesInStore } from "./profiles";

const svc = (flags: string[] = []) => createMockServices({ flags: new Set(flags) as never, now: () => new Date() }).profiles;
const as = (key: AccountKey): CurrentUser => structuredClone(DEMO_ACCOUNTS[key].user);
const unverifiedEmployer = (): CurrentUser => {
  const u = as("employer_owner");
  u.company = { ...u.company!, verified: false };
  return u;
};

beforeEach(() => resetStore());

describe("MockProfileService.getPublic", () => {
  it("public profile is visible to everyone", async () => {
    for (const viewer of [null, as("engineer"), as("employer_owner"), as("admin")]) {
      expect((await svc().getPublic(OPEN_HANDLE, viewer))?.handle).toBe(OPEN_HANDLE);
    }
  });

  it("hidden profile is null for everyone but owner", async () => {
    // The demo engineer owns OWN_HANDLE; hide it, then only she can open it.
    profilesInStore(getStore()).get(OWN_HANDLE)!.visibility = "hidden";
    for (const viewer of [null, as("employer_owner"), as("employer_recruiter"), as("employer_viewer"), as("admin")]) {
      expect(await svc().getPublic(OWN_HANDLE, viewer)).toBeNull();
    }
    expect((await svc().getPublic(OWN_HANDLE, as("engineer")))?.visibility).toBe("hidden");
    // A hidden profile owned by someone else: nobody here sees it.
    for (const viewer of [null, as("engineer"), as("employer_owner"), as("admin")]) {
      expect(await svc().getPublic(HIDDEN_HANDLE, viewer)).toBeNull();
    }
  });

  it("employers visibility null for anonymous, present for verified employer", async () => {
    expect(await svc().getPublic(EMPLOYERS_HANDLE, null)).toBeNull();
    expect(await svc().getPublic(EMPLOYERS_HANDLE, as("engineer"))).toBeNull();
    expect(await svc().getPublic(EMPLOYERS_HANDLE, as("admin"))).toBeNull();
    expect(await svc().getPublic(EMPLOYERS_HANDLE, unverifiedEmployer())).toBeNull();
    for (const key of ["employer_owner", "employer_recruiter", "employer_viewer"] as const) {
      expect((await svc().getPublic(EMPLOYERS_HANDLE, as(key)))?.handle).toBe(EMPLOYERS_HANDLE);
    }
  });

  it("an employer without a company record is not a verified employer", async () => {
    const u = as("employer_owner");
    u.company = null;
    expect(await svc().getPublic(EMPLOYERS_HANDLE, u)).toBeNull();
  });

  it("fields the engineer has not chosen to show are absent (not blank), for every viewer", async () => {
    const stored = profilesInStore(getStore()).get(OWN_HANDLE)!;
    expect(stored.privacy).toEqual({ showEmail: false, showPhone: false, showSalary: false, showEmployer: false });
    for (const viewer of [null, as("employer_owner"), as("engineer")]) {
      const p = (await svc().getPublic(OWN_HANDLE, viewer))!;
      expect(p).not.toHaveProperty("email");
      expect(p).not.toHaveProperty("phone");
      expect(p).not.toHaveProperty("expectedSalary");
      const current = p.experiences.filter((e) => e.end === null);
      expect(current.length).toBeGreaterThan(0);
      for (const e of current) expect(e).not.toHaveProperty("employer");
      // Past employers are always shown.
      expect(p.experiences.filter((e) => e.end !== null).every((e) => typeof e.employer === "string")).toBe(true);
      expect(JSON.stringify(p)).not.toContain(stored.email);
      expect(JSON.stringify(p)).not.toContain(stored.phone);
    }
  });

  it("fields the engineer shows are present", async () => {
    const stored = profilesInStore(getStore()).get(OPEN_HANDLE)!;
    const p = (await svc().getPublic(OPEN_HANDLE, null))!;
    expect(p.email).toBe(stored.email);
    expect(p.phone).toBe(stored.phone);
    expect(p.expectedSalary).toEqual(stored.expectedSalary);
    expect(p.experiences.find((e) => e.end === null)?.employer).toBeTruthy();
  });

  it("returns copies: changing the result does not change the store", async () => {
    const p = (await svc().getPublic(OPEN_HANDLE, null))!;
    p.skills.push("Hacked");
    p.name = "Hacked";
    const again = (await svc().getPublic(OPEN_HANDLE, null))!;
    expect(again.skills).not.toContain("Hacked");
    expect(again.name).not.toBe("Hacked");
  });

  it.each(["no-such-engineer", "", "x".repeat(5000), "../etc", 42 as unknown as string])("unknown or malformed handle %j is null", async (h) => {
    expect(await svc().getPublic(h, null)).toBeNull();
  });

  it("has a completeness with percent 0..100 and missing steps", async () => {
    const p = (await svc().getPublic(OPEN_HANDLE, null))!;
    expect(p.completeness.percent).toBeGreaterThanOrEqual(0);
    expect(p.completeness.percent).toBeLessThanOrEqual(100);
    expect(Array.isArray(p.completeness.missing)).toBe(true);
  });

  it("every fixture visibility state is covered", () => {
    const states = new Set([...profilesInStore(getStore()).values()].map((p) => p.visibility));
    expect(states).toEqual(new Set(["public", "employers", "hidden"]));
  });

  it("the demo engineer owns her profile", () => {
    expect(profilesInStore(getStore()).get(OWN_HANDLE)!.ownerId).toBe(DEMO_ACCOUNTS.engineer.user.id);
  });

  it("fails under the server_error scenario", async () => {
    await expect(svc(["server_error"]).getPublic(OPEN_HANDLE, null)).rejects.toThrow();
  });
});
