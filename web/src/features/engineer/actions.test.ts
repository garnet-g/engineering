// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isNotFound, redirectTarget, setMockCookies, setMockHeaders } from "../../../test/next-mocks";
import { sessionCookieFor } from "../../../test/session";
import { MAX_ALERTS } from "@/contracts/alerts";
import { idleForm, type FormState } from "@/contracts/core";
import { resetPublicActionLimits } from "@/lib/auth/guards";
import { DEMO_ENGINEER, OTHER_ENGINEER } from "@/mock/fixtures/engineer";
import { applicationsInStore } from "@/mock/services/applications";
import { alertsInStore } from "@/mock/services/jobs";
import { getStore, resetStore } from "@/mock/store";
import { createAlertAction, deleteAlertAction, toggleAlertAction, unsaveAction, withdrawAction } from "./actions";

const idle = idleForm();

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
}

async function signIn(account: Parameters<typeof sessionCookieFor>[0] = "engineer", scenario?: string) {
  const jar = (await sessionCookieFor(account)).jar;
  setMockCookies(scenario ? { ...jar, dev_scenario: scenario } : jar);
}

const app = (id: string) => applicationsInStore(getStore()).find((a) => a.id === id)!;
const myAlerts = () => alertsInStore(getStore()).filter((a) => a.userId === DEMO_ENGINEER);

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  resetPublicActionLimits();
  setMockCookies({});
  setMockHeaders({ host: "localhost:3000", "next-action": "x", referer: "http://localhost:3000/me/alerts" });
});
afterEach(() => vi.unstubAllEnvs());

const CALLS: [string, () => Promise<unknown>][] = [
  ["withdrawAction", () => withdrawAction("a-seed-roads")],
  ["createAlertAction", () => createAlertAction(idle, form({ q: "x", frequency: "daily" }))],
  ["toggleAlertAction", () => toggleAlertAction("al-seed-civil-nairobi")],
  ["deleteAlertAction", () => deleteAlertAction("al-seed-civil-nairobi")],
  ["unsaveAction", () => unsaveAction("j-109")],
];

describe("engineer actions are guarded first", () => {
  it("signed out: login with next = the page; employers and admins: 403; nothing changes", async () => {
    for (const [name, call] of CALLS) {
      setMockCookies({});
      expect(await redirectTarget(call), name).toBe("/login?next=%2Fme%2Falerts");
      for (const account of ["employer_owner", "admin"] as const) {
        await signIn(account);
        expect(await redirectTarget(call), `${name} as ${account}`).toBe("/forbidden");
      }
    }
    expect(app("a-seed-roads").status).toBe("submitted");
    expect(myAlerts()).toHaveLength(2);
  });

  it("an unknown id is checked after the guard: a visitor still goes to login", async () => {
    expect(await redirectTarget(() => withdrawAction("../../x"))).toBe("/login?next=%2Fme%2Falerts");
  });

  it("every exported action begins with requireRole(\"engineer\") (source check)", () => {
    const src = readFileSync(join(__dirname, "actions.ts"), "utf8");
    const bodies = [...src.matchAll(/export async function (\w+)\([^)]*\)[^{]*\{\n\s*([^\n]+)/g)];
    expect(bodies.map((m) => m[1])).toEqual(["withdrawAction", "createAlertAction", "toggleAlertAction", "deleteAlertAction", "unsaveAction"]);
    for (const m of bodies) expect(m[2], m[1]).toBe('const user = await requireRole("engineer");');
  });
});

describe("withdrawAction", () => {
  it("withdraws and returns to the application with a confirmation", async () => {
    await signIn();
    expect(await redirectTarget(() => withdrawAction("a-seed-roads"))).toBe("/me/applications/a-seed-roads?done=withdrawn");
    expect(app("a-seed-roads").status).toBe("withdrawn");
    // Idempotent: a second post (double click, back button) changes nothing.
    expect(await redirectTarget(() => withdrawAction("a-seed-roads"))).toBe("/me/applications/a-seed-roads?done=withdrawn");
    expect(app("a-seed-roads").timeline).toHaveLength(2);
  });

  it("a rejected application is not withdrawn; the page says why", async () => {
    await signIn();
    expect(await redirectTarget(() => withdrawAction("a-seed-network"))).toBe("/me/applications/a-seed-network?done=final");
    expect(app("a-seed-network").status).toBe("rejected");
  });

  it("someone else's, unknown or malformed ids are 404 and nothing changes", async () => {
    await signIn();
    for (const id of ["a-seed-amina", "no-such", "", "../a-seed-roads", "x".repeat(65), "__proto__x?"]) {
      expect(await isNotFound(() => withdrawAction(id)), id).toBe(true);
    }
    expect(app("a-seed-amina").status).toBe("submitted");
  });
});

describe("createAlertAction", () => {
  it("creates from the posted search fields, re-parsed, and returns to the list", async () => {
    await signIn();
    const fd = form({ q: "  bridges   <b>  ", discipline: "civil", location: "atlantis", type: "contract", remote: "1", salary_min: "abc", frequency: "weekly" });
    expect(await redirectTarget(() => createAlertAction(idle, fd))).toBe("/me/alerts?done=created");
    const created = myAlerts().find((a) => a.filters.q === "bridges <b>")!;
    expect(created).toMatchObject({ frequency: "weekly", active: true, userId: DEMO_ENGINEER });
    expect(created.filters).toMatchObject({ discipline: "civil", location: null, type: "contract", remote: true, salaryMin: null, page: 1, sort: "newest" });
  });

  it("never takes a user id, page, sort or unknown field from the form", async () => {
    await signIn();
    const fd = form({ q: "pumps", frequency: "daily", userId: OTHER_ENGINEER, page: "9", sort: "salary", __proto__: "x" });
    await redirectTarget(() => createAlertAction(idle, fd));
    expect(alertsInStore(getStore()).filter((a) => a.userId === OTHER_ENGINEER)).toHaveLength(1);
    expect(myAlerts().find((a) => a.filters.q === "pumps")!.filters).toMatchObject({ page: 1, sort: "newest" });
  });

  it("frequency must be daily or weekly", async () => {
    await signIn();
    for (const frequency of ["", "hourly", "constructor", "DAILY"]) {
      const state = (await createAlertAction(idle, form({ q: "x", frequency }))) as FormState;
      expect(state.errors.frequency, frequency).toEqual(["Choose how often to hear about new jobs."]);
      expect(state.values.q).toBe("x");
    }
    expect(myAlerts()).toHaveLength(2);
  });

  it(`refuses a ${MAX_ALERTS + 1}st alert`, async () => {
    await signIn();
    for (let i = myAlerts().length; i < MAX_ALERTS; i++) await redirectTarget(() => createAlertAction(idle, form({ q: `w${i}`, frequency: "daily" })));
    expect(myAlerts()).toHaveLength(MAX_ALERTS);
    const state = (await createAlertAction(idle, form({ q: "more", frequency: "daily" }))) as FormState;
    expect(state.formErrors[0]).toMatch(/20 alerts, the most you can keep/);
    expect(myAlerts()).toHaveLength(MAX_ALERTS);
  });

  it("the same search twice is refused with a message", async () => {
    await signIn();
    const state = (await createAlertAction(idle, form({ discipline: "civil", location: "nairobi", frequency: "weekly" }))) as FormState;
    expect(state.formErrors).toEqual(["You already have an alert for this search."]);
  });
});

describe("toggleAlertAction and deleteAlertAction", () => {
  it("pause, resume and delete the engineer's own alert", async () => {
    await signIn();
    expect(await redirectTarget(() => toggleAlertAction("al-seed-civil-nairobi"))).toBe("/me/alerts?done=paused");
    expect(await redirectTarget(() => toggleAlertAction("al-seed-civil-nairobi"))).toBe("/me/alerts?done=resumed");
    expect(await redirectTarget(() => deleteAlertAction("al-seed-civil-nairobi"))).toBe("/me/alerts?done=deleted");
    expect(myAlerts().map((a) => a.id)).toEqual(["al-seed-structural"]);
  });

  it("another engineer's alert is 404 for both, and stays as it was", async () => {
    await signIn();
    expect(await isNotFound(() => toggleAlertAction("al-seed-amina"))).toBe(true);
    expect(await isNotFound(() => deleteAlertAction("al-seed-amina"))).toBe(true);
    expect(await isNotFound(() => deleteAlertAction("<script>"))).toBe(true);
    expect(alertsInStore(getStore()).find((a) => a.id === "al-seed-amina")).toMatchObject({ active: true });
  });
});

describe("unsaveAction", () => {
  it("removes a saved job, even an expired one, and returns to the list", async () => {
    await signIn();
    expect(await redirectTarget(() => unsaveAction("j-128"))).toBe("/me/saved?done=removed");
    const saved = (getStore().data["jobs.saved"] as Map<string, Set<string>>).get(DEMO_ENGINEER)!;
    expect([...saved]).toEqual(["j-109", "j-122"]);
    expect(await isNotFound(() => unsaveAction("../j-109"))).toBe(true);
  });
});
