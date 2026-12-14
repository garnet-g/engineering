// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isNotFound, redirectTarget, setMockCookies, setMockHeaders } from "../../../test/next-mocks";
import { sessionCookieFor } from "../../../test/session";
import { idleForm } from "@/contracts/core";
import { resetPublicActionLimits } from "@/lib/auth/guards";
import { createMockServices } from "@/mock";
import { DEMO_CV_KEY, OWN_HANDLE } from "@/mock/fixtures/profiles";
import { profilesInStore } from "@/mock/services/profiles";
import { filesInStore, MockUploadService } from "@/mock/services/uploads";
import { getStore, resetStore } from "@/mock/store";
import { saveStepAction, visibilityAction } from "./actions";
import type { StepState } from "./fields";

const ENGINEER = "u-eng-wanjiru";
const ctx = { flags: new Set<never>(), now: () => new Date() };
const services = () => createMockServices(ctx);
const stored = () => profilesInStore(getStore()).get(OWN_HANDLE)!;
const idle = idleForm() as StepState;

function form(fields: Record<string, string>): FormData {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
}

async function signIn(account: Parameters<typeof sessionCookieFor>[0] = "engineer") {
  setMockCookies((await sessionCookieFor(account)).jar);
}

/** A finished upload of `kind` owned by `userId` (straight into mock storage). */
function storedUpload(userId: string, kind: "cv" | "certificate", key = `up_${"k".repeat(28)}${Math.random().toString(36).slice(2, 6).padEnd(4, "0")}`) {
  filesInStore(getStore()).set(key, { ownerId: userId, kind, contentType: "application/pdf", name: `${kind}.pdf`, size: 5, bytes: new Uint8Array([37, 80, 68, 70, 45]), uploadedAt: 0 });
  return key;
}

const BASICS = { headline: "Bridge engineer", discipline: "Civil", subDiscipline: "Bridges", yearsExperience: "7", location: "Mombasa", bio: "I build bridges." };

beforeEach(() => {
  vi.stubEnv("SERVICES", "mock");
  resetStore();
  resetPublicActionLimits();
  setMockCookies({});
  setMockHeaders({ host: "localhost:3000", "next-action": "x", referer: "http://localhost:3000/me/profile/basics" });
});
afterEach(() => vi.unstubAllEnvs());

describe("saveStepAction", () => {
  it("is guarded first: signed out goes to login with next, even for an unknown step", async () => {
    const spy = vi.spyOn(createMockServices(ctx).profiles.constructor.prototype, "saveStep");
    expect(await redirectTarget(() => saveStepAction("basics", idle, form(BASICS)))).toBe("/login?next=%2Fme%2Fprofile%2Fbasics");
    expect(await redirectTarget(() => saveStepAction("nope", idle, form({})))).toBe("/login?next=%2Fme%2Fprofile%2Fbasics");
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("an employer is refused (403 page), nothing saved", async () => {
    await signIn("employer_owner");
    expect(await redirectTarget(() => saveStepAction("basics", idle, form(BASICS)))).toBe("/forbidden");
    expect(stored().headline).not.toBe(BASICS.headline);
  });

  it("unknown step is 404", async () => {
    await signIn();
    for (const step of ["nope", "__proto__", "constructor", "../basics", ""]) {
      expect(await isNotFound(() => saveStepAction(step, idle, form(BASICS))), step).toBe(true);
    }
  });

  it("saveStep returns saved state and new percent", async () => {
    await signIn();
    const p = stored();
    p.portfolio = [];
    p.availability = null; // 5 of 7 steps done
    expect((await services().profiles.getOwn(ENGINEER)).completeness.percent).toBe(71);
    const state = await saveStepAction("portfolio", idle, form({ "portfolio.0.title": "Footbridge", "portfolio.0.description": "", "portfolio.0.url": "https://example.com/bridge" }));
    expect(state.status).toBe("ok");
    expect(state.message).toBe("Saved");
    expect(state.savedAt).toEqual(expect.any(Number));
    expect(state.completeness?.percent).toBe(86);
    expect(state.completeness?.missing.map((m) => m.step)).toEqual(["preferences"]);
    expect(state.values).toMatchObject({ "portfolio.0.title": "Footbridge", "portfolio.0.url": "https://example.com/bridge" });
    expect(stored().portfolio).toEqual([{ title: "Footbridge", description: null, url: "https://example.com/bridge" }]);
  });

  it("saves basics and trims text", async () => {
    await signIn();
    const state = await saveStepAction("basics", idle, form({ ...BASICS, headline: "  Bridge engineer  " }));
    expect(state.status).toBe("ok");
    expect(stored()).toMatchObject({ headline: "Bridge engineer", discipline: "Civil", yearsExperience: 7, location: "Mombasa" });
  });

  it("refuses bad values with field errors and keeps what was typed; nothing saved", async () => {
    await signIn();
    const before = stored().headline;
    const state = await saveStepAction("basics", idle, form({ ...BASICS, headline: "", discipline: "Astrology", yearsExperience: "200" }));
    expect(state.status).toBe("error");
    expect(Object.keys(state.errors).sort()).toEqual(["discipline", "headline", "yearsExperience"]);
    expect(state.values.discipline).toBe("Astrology");
    expect(stored().headline).toBe(before);
  });

  it("registration number required when body chosen", async () => {
    await signIn();
    const state = await saveStepAction("certifications", idle, form({ "registration.body": "EBK", "registration.number": "" }));
    expect(state.status).toBe("error");
    expect(state.errors["registration.number"]).toEqual(["Enter your registration number."]);
    const ok = await saveStepAction("certifications", idle, form({ "registration.body": "", "registration.number": "" }));
    expect(ok.status).toBe("ok");
    expect(stored().registration).toBeNull();
  });

  it("a changed registration number is no longer verified", async () => {
    await signIn();
    expect(stored().registration).toMatchObject({ body: "EBK", number: "A-10231", verified: true });
    await saveStepAction("certifications", idle, form({ "registration.body": "EBK", "registration.number": "A-10231" }));
    expect(stored().registration?.verified).toBe(true);
    await saveStepAction("certifications", idle, form({ "registration.body": "EBK", "registration.number": "A-99999" }));
    expect(stored().registration).toEqual({ body: "EBK", number: "A-99999", verified: false });
  });

  it("list rows: blank rows are skipped, removed rows dropped, errors keep the row's own field names", async () => {
    await signIn();
    const state = await saveStepAction(
      "education",
      idle,
      form({
        "education.0.institution": "Old school",
        "education.0.qualification": "BSc",
        "education.0.remove": "1",
        "education.1.institution": "",
        "education.1.qualification": "",
        "education.2.institution": "Coast Polytechnic",
        "education.2.qualification": "",
        "education.2.year": "1800",
      }),
    );
    expect(state.status).toBe("error");
    expect(Object.keys(state.errors).sort()).toEqual(["education.2.qualification", "education.2.year"]);
  });

  it("experience: months become dates, an empty end is the current job, end before start is refused", async () => {
    await signIn();
    const bad = await saveStepAction("experience", idle, form({ "experiences.0.title": "Engineer", "experiences.0.employer": "Tembo", "experiences.0.start": "2022-05", "experiences.0.end": "2021-01" }));
    expect(bad.errors["experiences.0.end"]).toEqual(["The end must be after the start."]);
    const ok = await saveStepAction("experience", idle, form({ "experiences.0.title": "Engineer", "experiences.0.employer": "Tembo", "experiences.0.start": "2022-05", "experiences.0.end": "" }));
    expect(ok.status).toBe("ok");
    expect(stored().experiences).toEqual([{ title: "Engineer", employer: "Tembo", location: null, start: "2022-05-01T00:00:00Z", end: null, summary: null }]);
  });

  it("portfolio links must be http(s)", async () => {
    await signIn();
    for (const url of ["javascript:alert(1)", "data:text/html,x", "ftp://x.example", "//evil.example"]) {
      const state = await saveStepAction("portfolio", idle, form({ "portfolio.0.title": "X", "portfolio.0.url": url }));
      expect(state.errors["portfolio.0.url"], url).toBeDefined();
    }
  });

  it("a CV key from the form must be the user's own cv upload", async () => {
    await signIn();
    const prefs = { availability: "Available now", expectedSalary: "" };
    const theirs = storedUpload("u-eng-amina", "cv");
    const cert = storedUpload(ENGINEER, "certificate");
    for (const key of [theirs, cert, "up_" + "z".repeat(32), "../../secret"]) {
      const state = await saveStepAction("preferences", idle, form({ ...prefs, cvKey: key }));
      expect(state.status, key).toBe("error");
      expect(state.errors.cvKey, key).toBeDefined();
    }
    expect(stored().cv?.key).toBe(DEMO_CV_KEY);
    const mine = storedUpload(ENGINEER, "cv");
    expect((await saveStepAction("preferences", idle, form({ ...prefs, cvKey: mine }))).status).toBe("ok");
    expect(stored().cv?.key).toBe(mine);
  });

  it("a certificate file must be the user's own certificate upload", async () => {
    await signIn();
    const theirs = storedUpload("u-eng-amina", "certificate");
    const row = { "certifications.0.name": "Fire safety", "certifications.0.issuer": "Safety board", "certifications.0.year": "2022" };
    const bad = await saveStepAction("certifications", idle, form({ ...row, "certifications.0.fileKey": theirs }));
    expect(bad.errors["certifications.0.fileKey"]).toEqual(["Upload this certificate again."]);
    const mine = storedUpload(ENGINEER, "certificate");
    expect((await saveStepAction("certifications", idle, form({ ...row, "certifications.0.fileKey": mine }))).status).toBe("ok");
    expect(stored().certifications[0]).toMatchObject({ name: "Fire safety", verified: false, file: { key: mine } });
  });

  it("ignores a user id or handle in the form: it always saves the session user's profile", async () => {
    await signIn();
    const amina = profilesInStore(getStore()).get("amina-otieno")!;
    const before = amina.headline;
    await saveStepAction("basics", idle, form({ ...BASICS, userId: "u-eng-amina", handle: "amina-otieno", ownerId: "u-eng-amina" }));
    expect(amina.headline).toBe(before);
    expect(stored().headline).toBe(BASICS.headline);
  });

  it("autosave saves are flagged so the form does not move focus", async () => {
    await signIn();
    const state = await saveStepAction("basics", idle, form({ ...BASICS, headline: "", autosave: "1" }));
    expect(state.values.autosave).toBe("1");
  });

  it("Save and continue goes to the next step, and the last step to the overview", async () => {
    await signIn();
    expect(await redirectTarget(() => saveStepAction("basics", idle, form({ ...BASICS, then: "next" })))).toBe("/me/profile/experience");
    expect(await redirectTarget(() => saveStepAction("preferences", idle, form({ availability: "Available now", expectedSalary: "", cvKey: "", then: "next" })))).toBe(
      "/me/profile?saved=1",
    );
  });

  it("a new engineer gets an empty profile on first save", async () => {
    const { usersInStore } = await import("@/mock/services/auth");
    const users = usersInStore(getStore());
    users.set("u-new", { ...structuredClone(users.get(ENGINEER)!), id: "u-new", name: "Neema Atieno" });
    const { sealSession } = await import("../../../test/session");
    setMockCookies({ ec_session: await sealSession({ sid: "s", userId: "u-new", csrf: "c", issuedAt: Date.now() }) });
    const state = await saveStepAction("basics", idle, form(BASICS));
    expect(state.status).toBe("ok");
    const own = await services().profiles.getOwn("u-new");
    expect(own.handle).toBe("neema-atieno");
    expect(own.completeness.percent).toBe(14);
  });
});

describe("visibility", () => {
  it("visibilityAction is guarded first", async () => {
    expect(await redirectTarget(() => visibilityAction(form({ visibility: "hidden" })))).toMatch(/^\/login\?next=/);
    expect(stored().visibility).toBe("public");
  });

  it("changing visibility, then saving any step, never puts hidden fields on the public page", async () => {
    await signIn();
    const p = stored();
    p.privacy = { showEmail: false, showPhone: false, showSalary: false, showEmployer: false };
    expect(await redirectTarget(() => visibilityAction(form({ visibility: "public" })))).toBe("/me/profile?saved=visibility");
    await saveStepAction("preferences", idle, form({ availability: "Available now", expectedSalary: "450000", cvKey: DEMO_CV_KEY }));
    await saveStepAction("basics", idle, form(BASICS));
    const pub = (await services().profiles.getPublic(OWN_HANDLE, null))!;
    const json = JSON.stringify(pub);
    expect(pub).not.toHaveProperty("email");
    expect(pub).not.toHaveProperty("phone");
    expect(pub).not.toHaveProperty("expectedSalary");
    expect(pub).not.toHaveProperty("own");
    expect(pub).not.toHaveProperty("cv");
    expect(json).not.toContain(p.email);
    expect(json).not.toContain(p.phone);
    expect(json).not.toContain("450000");
    expect(json).not.toContain(DEMO_CV_KEY);
    expect(json).not.toContain("Mara Structures"); // the current employer stays hidden
    // Hidden: gone for everyone but the owner.
    await visibilityAction(form({ visibility: "hidden" })).catch(() => {});
    expect(await services().profiles.getPublic(OWN_HANDLE, null)).toBeNull();
  });

  it("an unknown visibility changes nothing", async () => {
    await signIn();
    expect(await redirectTarget(() => visibilityAction(form({ visibility: "everyone" })))).toBe("/me/profile");
    expect(stored().visibility).toBe("public");
  });
});

describe("mock profile service", () => {
  it("getOwn keeps owner-only fields under `own`, and the preview part matches the public view", async () => {
    const own = await services().profiles.getOwn(ENGINEER);
    expect(own.own).toMatchObject({ email: stored().email, cv: { key: DEMO_CV_KEY } });
    const { own: _own, ownedByViewer: _o, ...preview } = own; // eslint-disable-line @typescript-eslint/no-unused-vars
    const pub = await services().profiles.getPublic(OWN_HANDLE, null);
    expect(preview).toEqual(pub);
  });

  it("profile_low forces 40 percent and lists missing steps", async () => {
    const low = createMockServices({ flags: new Set(["profile_low"]), now: () => new Date() }).profiles;
    const own = await low.getOwn(ENGINEER);
    expect(own.completeness.percent).toBe(40);
    expect(own.completeness.missing.map((m) => m.step)).toEqual(["education", "certifications", "portfolio", "preferences"]);
    expect(low.completeness(own).percent).toBe(40);
  });

  it("signedUrl for the demo CV works for its owner only", async () => {
    const uploads = new MockUploadService(ctx);
    expect(await uploads.signedUrl(DEMO_CV_KEY, ENGINEER)).toMatch(/^\/api\/mock-upload\/up_[\w-]{32}\?exp=\d+&sig=/);
    expect(await uploads.signedUrl(DEMO_CV_KEY, "u-emp-otieno")).toBeNull();
  });
});
