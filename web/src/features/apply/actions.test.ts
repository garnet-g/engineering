// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { redirectTarget, setMockCookies, setMockHeaders } from "../../../test/next-mocks";
import { sessionCookieFor } from "../../../test/session";
import { MAX_COVER_LETTER } from "@/contracts/applications";
import { idleForm, type FormState } from "@/contracts/core";
import { resetPublicActionLimits } from "@/lib/auth/guards";
import { createMockServices } from "@/mock";
import { EXPIRED_SLUG } from "@/mock/fixtures/jobs";
import { DEMO_CV_KEY } from "@/mock/fixtures/profiles";
import { applicationsInStore } from "@/mock/services/applications";
import { jobsInStore } from "@/mock/services/jobs";
import { filesInStore } from "@/mock/services/uploads";
import { getStore, resetStore } from "@/mock/store";
import { applyAction } from "./actions";

const SLUG = "electrical-design-engineer-savanna-grid"; // asks q-notice (required) and q-solar
const PLAIN = "senior-structural-engineer-mara-structures"; // no questions
const ENGINEER = "u-eng-wanjiru";
const idle = idleForm();
const services = (flags: string[] = []) => createMockServices({ flags: new Set(flags) as never, now: () => new Date() });

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
}

const GOOD = { cv: "profile", cvKey: "", coverLetter: "I would like this role.", "answers.q-notice": "One month" };

async function signIn(account: Parameters<typeof sessionCookieFor>[0] = "engineer", scenario?: string) {
  const jar = (await sessionCookieFor(account)).jar;
  setMockCookies(scenario ? { ...jar, dev_scenario: scenario } : jar);
}

function upload(userId: string, kind: "cv" | "certificate") {
  const key = `up_${kind.padEnd(4, "x")}${"q".repeat(26)}${Math.floor(Math.random() * 90 + 10)}`;
  filesInStore(getStore()).set(key, { ownerId: userId, kind, contentType: "application/pdf", name: "Other CV.pdf", size: 5, bytes: new Uint8Array([37, 80, 68, 70, 45]), uploadedAt: 0 });
  return key;
}

const errorsOf = (s: FormState) => [...s.formErrors, ...Object.values(s.errors).flat()];

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  // These tests count applications from none: drop the seeded engineer-area applications.
  applicationsInStore(getStore()).length = 0;
  resetPublicActionLimits();
  setMockCookies({});
  setMockHeaders({ host: "localhost:3000", "next-action": "x", referer: `http://localhost:3000/jobs/${SLUG}/apply` });
});
afterEach(() => vi.unstubAllEnvs());

describe("applyAction", () => {
  it("is guarded first: signed out goes to login with next = the apply page, nothing stored", async () => {
    expect(await redirectTarget(() => applyAction(SLUG, idle, form(GOOD)))).toBe(`/login?next=${encodeURIComponent(`/jobs/${SLUG}/apply`)}`);
    expect(applicationsInStore(getStore())).toEqual([]);
  });

  it("employers and admins are refused", async () => {
    for (const account of ["employer_owner", "admin"] as const) {
      await signIn(account);
      expect(await redirectTarget(() => applyAction(SLUG, idle, form(GOOD)))).toBe("/forbidden");
    }
    expect(applicationsInStore(getStore())).toEqual([]);
  });

  it("successful apply appears in my applications", async () => {
    await signIn();
    const before = jobsInStore(getStore()).find((j) => j.slug === SLUG)!.applicantCount;
    expect(await redirectTarget(() => applyAction(SLUG, idle, form({ ...GOOD, "answers.q-solar": "A 2 MW plant", "answers.q-evil": "ignored" })))).toBe(
      `/jobs/${SLUG}/apply/done`,
    );
    const mine = await services().applications.myApplications(ENGINEER, null, 1);
    expect(mine.total).toBe(1);
    const app = mine.items[0]!;
    expect(app).toMatchObject({ status: "submitted", coverLetter: "I would like this role.", answers: { "q-notice": "One month", "q-solar": "A 2 MW plant" }, notes: [] });
    expect(app.job.slug).toBe(SLUG);
    expect(app.cv?.name).toBe("Wanjiru Kamau CV.pdf");
    expect(app.cv?.signedUrl).toMatch(/^\/api\/mock-upload\//);
    expect(app.timeline).toEqual([{ status: "submitted", at: app.appliedAt }]);
    expect(app.engineer).not.toHaveProperty("own");
    expect(applicationsInStore(getStore())[0]!.cvKey).toBe(DEMO_CV_KEY);
    expect(jobsInStore(getStore()).find((j) => j.slug === SLUG)!.applicantCount).toBe(before + 1);
    expect((await services().applications.myApplications(ENGINEER, "rejected", 1)).total).toBe(0);
    expect(await services().applications.forJob(ENGINEER, SLUG)).toMatchObject({ id: app.id });
    expect(await services().applications.forJob("u-eng-amina", SLUG)).toBeNull();
  });

  it("a second application (double submit) is refused with a clear message; still one stored", async () => {
    await signIn();
    await redirectTarget(() => applyAction(SLUG, idle, form(GOOD)));
    const again = (await applyAction(SLUG, idle, form(GOOD))) as FormState;
    expect(again.formErrors).toEqual(["You have already applied for this job."]);
    expect(again.values.coverLetter).toBe(GOOD.coverLetter);
    expect(applicationsInStore(getStore())).toHaveLength(1);
  });

  it("apply blocked when email unverified", async () => {
    await signIn("engineer", "email_unverified");
    const state = (await applyAction(SLUG, idle, form(GOOD))) as FormState;
    expect(state.formErrors).toEqual(["Verify your email address before you apply."]);
    expect(applicationsInStore(getStore())).toEqual([]);
  });

  it("blocked when the profile is under 60 percent", async () => {
    await signIn("engineer", "profile_low");
    const state = (await applyAction(SLUG, idle, form(GOOD))) as FormState;
    expect(state.formErrors).toEqual(["Your profile must be at least 60% complete before you apply."]);
    expect(applicationsInStore(getStore())).toEqual([]);
  });

  it("only live jobs: expired, draft and unknown jobs are refused", async () => {
    await signIn();
    const draft = jobsInStore(getStore()).find((j) => j.status === "draft")!.slug;
    for (const slug of [EXPIRED_SLUG, draft, "no-such-job", "x".repeat(500)]) {
      const state = (await applyAction(slug, idle, form(GOOD))) as FormState;
      expect(state.formErrors, slug).toEqual(["This job is no longer taking applications."]);
    }
    expect(applicationsInStore(getStore())).toEqual([]);
  });

  it("an uploaded CV must be the user's own cv upload", async () => {
    await signIn();
    for (const key of [upload("u-eng-amina", "cv"), upload(ENGINEER, "certificate"), "", "up_" + "n".repeat(32), "../etc"]) {
      const state = (await applyAction(PLAIN, idle, form({ ...GOOD, cv: "upload", cvKey: key }))) as FormState;
      expect(state.errors.cvKey, key).toEqual(["Upload your CV, or choose another option."]);
    }
    expect(applicationsInStore(getStore())).toEqual([]);
    const mine = upload(ENGINEER, "cv");
    expect(await redirectTarget(() => applyAction(PLAIN, idle, form({ ...GOOD, cv: "upload", cvKey: mine })))).toBe(`/jobs/${PLAIN}/apply/done`);
    expect(applicationsInStore(getStore())[0]!.cvKey).toBe(mine);
  });

  it("never trusts a user id or another user's key from the form", async () => {
    await signIn();
    const theirs = upload("u-eng-amina", "cv");
    await redirectTarget(() => applyAction(PLAIN, idle, form({ ...GOOD, cv: "none", cvKey: theirs, userId: "u-eng-amina", engineer: "amina-otieno" })));
    const stored = applicationsInStore(getStore());
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ userId: ENGINEER, cvKey: null });
  });

  it("no CV on the profile: choosing it is an error on the CV field", async () => {
    await signIn();
    const { profilesInStore } = await import("@/mock/services/profiles");
    profilesInStore(getStore()).get("wanjiru-kamau")!.cv = null;
    const state = (await applyAction(PLAIN, idle, form(GOOD))) as FormState;
    expect(state.errors.cv).toEqual(["There is no CV on your profile. Upload one here, or send without a CV."]);
  });

  it("required questions, a missing CV choice and the length caps are checked", async () => {
    await signIn();
    const state = (await applyAction(SLUG, idle, form({ cv: "everything", coverLetter: "x".repeat(MAX_COVER_LETTER + 1), "answers.q-notice": " " }))) as FormState;
    expect(Object.keys(state.errors).sort()).toEqual(["answers.q-notice", "coverLetter", "cv"]);
    expect(errorsOf(state)).toContain("Answer this question.");
    expect(applicationsInStore(getStore())).toEqual([]);
  });

  it("stores a cover letter with markup as plain text, as written", async () => {
    await signIn();
    const evil = '<script>alert("x")</script><img src=x onerror=alert(1)>';
    await redirectTarget(() => applyAction(PLAIN, idle, form({ ...GOOD, coverLetter: evil })));
    expect(applicationsInStore(getStore())[0]!.coverLetter).toBe(evil);
  });
});

describe("mock ApplicationService", () => {
  it("a concurrent double submit stores one application (the duplicate check sits next to the insert)", async () => {
    const s = services();
    const before = jobsInStore(getStore()).find((j) => j.slug === SLUG)!.applicantCount;
    const input = { cvKey: null, coverLetter: "Twice", answers: { "q-notice": "Now" } };
    const results = await Promise.all([s.applications.apply(ENGINEER, SLUG, input), s.applications.apply(ENGINEER, SLUG, input), s.applications.apply(ENGINEER, SLUG, input)]);
    expect(results.filter((r) => "id" in r)).toHaveLength(1);
    expect(results.filter((r) => "formErrors" in r).map((r) => (r as FormState).formErrors)).toEqual([
      ["You have already applied for this job."],
      ["You have already applied for this job."],
    ]);
    expect(applicationsInStore(getStore()).filter((a) => a.userId === ENGINEER)).toHaveLength(1);
    expect(jobsInStore(getStore()).find((j) => j.slug === SLUG)!.applicantCount).toBe(before + 1);
  });

  it("a concurrent double submit through the action stores one application", async () => {
    await signIn();
    const outcomes = await Promise.all([redirectTarget(() => applyAction(SLUG, idle, form(GOOD))), redirectTarget(() => applyAction(SLUG, idle, form(GOOD)))]);
    expect(outcomes.filter((o) => o === `/jobs/${SLUG}/apply/done`)).toHaveLength(1);
    expect(applicationsInStore(getStore())).toHaveLength(1);
  });

  it("refuses a cv key the user does not own, even when called directly", async () => {
    const theirs = upload("u-eng-amina", "cv");
    const r = await services().applications.apply(ENGINEER, PLAIN, { cvKey: theirs, coverLetter: "", answers: {} });
    expect(r).toMatchObject({ status: "error", errors: { cv: ["Choose your CV again."] } });
  });

  it("myApplications pages 10 at a time, newest first, and clamps the page", async () => {
    const live = jobsInStore(getStore()).filter((j) => j.status === "live").slice(0, 12);
    let t = Date.parse("2026-12-01T00:00:00Z");
    for (const j of live) {
      const s = createMockServices({ flags: new Set(), now: () => new Date((t += 60_000)) });
      await s.applications.apply(ENGINEER, j.slug, { cvKey: null, coverLetter: "", answers: { "q-notice": "Now" } });
    }
    const p1 = await services().applications.myApplications(ENGINEER, null, 1);
    expect(p1).toMatchObject({ page: 1, perPage: 10, total: 12 });
    expect(p1.items[0]!.job.slug).toBe(live.at(-1)!.slug);
    expect((await services().applications.myApplications(ENGINEER, null, 99)).page).toBe(2);
    expect((await services().applications.myApplications(ENGINEER, null, -3)).page).toBe(1);
  });
});
