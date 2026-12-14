import "server-only";
import { randomBytes } from "node:crypto";
import type { CurrentUser } from "@/contracts/auth";
import type { FormState } from "@/contracts/core";
import {
  isHandle,
  PROFILE_STEPS,
  type Completeness,
  type EngineerProfile,
  type OwnFile,
  type OwnProfile,
  type ProfileStep,
  type StepValues,
  type Visibility,
} from "@/contracts/profiles";
import type { ProfileService } from "@/contracts/services";
import type { UploadKind } from "@/contracts/uploads";
import { buildProfiles, type StoredProfile } from "../fixtures/profiles";
import type { MockContext } from "../index";
import { getStore, registerSeed, type Store } from "../store";
import { usersInStore } from "./auth";
import { filesInStore } from "./uploads";

registerSeed("profiles", (s) => {
  s.data["profiles"] = new Map(buildProfiles().map((p) => [p.handle, p]));
});

/** The stored profiles by handle (shared, mutable). For mock services and tests only. */
export function profilesInStore(s: Store): Map<string, StoredProfile> {
  return s.data["profiles"] as Map<string, StoredProfile>;
}

// Helpers live outside the class: every class method must be a ProfileService method (see endpoints.test).

type Checked = Pick<
  EngineerProfile,
  "headline" | "discipline" | "location" | "experiences" | "education" | "skills" | "registration" | "certifications" | "portfolio" | "availability"
>;

const STEP_CHECKS: Record<ProfileStep, [done: (p: Checked) => boolean, label: string]> = {
  basics: [(p) => !!(p.headline && p.discipline && p.location), "Add a headline, discipline and location"],
  experience: [(p) => p.experiences.length > 0, "Add your work experience"],
  education: [(p) => p.education.length > 0, "Add your education"],
  skills: [(p) => p.skills.length >= 3, "Add at least three skills"],
  certifications: [(p) => !!p.registration || p.certifications.length > 0, "Add your registration or a certificate"],
  portfolio: [(p) => p.portfolio.length > 0, "Add a piece of work"],
  preferences: [(p) => !!p.availability, "Say when you can start"],
};

/** Steps the `profile_low` scenario always reports missing (with the score forced to 40). */
const LOW_STEPS: readonly ProfileStep[] = ["education", "certifications", "portfolio", "preferences"];
export const LOW_PERCENT = 40;

/** Each of the seven steps counts equally. */
export function completenessOf(p: Checked): Completeness {
  const missing = PROFILE_STEPS.filter((step) => !STEP_CHECKS[step][0](p)).map((step) => ({ step, label: STEP_CHECKS[step][1] }));
  return { percent: Math.round(((PROFILE_STEPS.length - missing.length) / PROFILE_STEPS.length) * 100), missing };
}

/** completenessOf, with the `profile_low` scenario applied. */
function scored(ctx: MockContext, p: Checked): Completeness {
  const c = completenessOf(p);
  if (!ctx.flags.has("profile_low")) return c;
  const steps = new Set<ProfileStep>([...c.missing.map((m) => m.step), ...LOW_STEPS]);
  return { percent: Math.min(c.percent, LOW_PERCENT), missing: PROFILE_STEPS.filter((s) => steps.has(s)).map((step) => ({ step, label: STEP_CHECKS[step][1] })) };
}

/** May `viewer` open this profile page? The owner always; otherwise by visibility. */
function canSee(p: StoredProfile, viewer: CurrentUser | null): boolean {
  if (viewer && viewer.id === p.ownerId) return true;
  if (p.visibility === "public") return true;
  if (p.visibility === "employers") return !!viewer && viewer.role === "employer" && viewer.company?.verified === true;
  return false;
}

/**
 * The profile as pages may see it: copies only, every field picked by name, and the fields the
 * engineer hides left out entirely. Files (CV, certificate scans) are never part of it.
 */
function filtered(ctx: MockContext, p: StoredProfile): EngineerProfile {
  const out: EngineerProfile = {
    handle: p.handle,
    name: p.name,
    avatarUrl: p.avatarUrl,
    headline: p.headline,
    discipline: p.discipline,
    subDiscipline: p.subDiscipline,
    yearsExperience: p.yearsExperience,
    location: p.location,
    availability: p.availability,
    bio: p.bio,
    skills: [...p.skills],
    software: [...p.software],
    experiences: p.experiences.map(({ title, employer, location, start, end, summary }) =>
      end === null && !p.privacy.showEmployer ? { title, location, start, end, summary } : { title, employer, location, start, end, summary },
    ),
    education: p.education.map(({ institution, qualification, field, year }) => ({ institution, qualification, field, year })),
    certifications: p.certifications.map(({ name, issuer, year, verified }) => ({ name, issuer, year, verified })),
    portfolio: p.portfolio.map(({ title, description, url }) => ({ title, description, url })),
    registration: p.registration && { body: p.registration.body, number: p.registration.number, verified: p.registration.verified },
    completeness: scored(ctx, p),
    visibility: p.visibility,
  };
  if (p.privacy.showEmail) out.email = p.email;
  if (p.privacy.showPhone) out.phone = p.phone;
  if (p.privacy.showSalary && p.expectedSalary) out.expectedSalary = { ...p.expectedSalary };
  return out;
}

/** The snapshot an application keeps of a stored profile: the preview, with no scenario applied. For seeding. */
export function snapshotOf(p: StoredProfile): EngineerProfile {
  return filtered({ flags: new Set(), now: () => new Date() }, p);
}

const copyFile = (f: OwnFile | null | undefined): OwnFile | null => (f ? { key: f.key, name: f.name } : null);

/** The owner's view: the public preview plus the fields only they may see. */
function ownView(ctx: MockContext, p: StoredProfile): OwnProfile {
  const preview = filtered(ctx, p);
  preview.ownedByViewer = true;
  return {
    ...preview,
    own: {
      email: p.email,
      phone: p.phone,
      expectedSalary: p.expectedSalary && { ...p.expectedSalary },
      employers: p.experiences.map((e) => e.employer),
      cv: copyFile(p.cv),
      certificateFiles: p.certifications.map((c) => copyFile(c.file)),
    },
  };
}

function slug(text: string): string {
  return text.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "engineer";
}

/** The user's stored profile; a new engineer gets an empty one with a fresh handle. */
function ownStored(s: Store, userId: string): StoredProfile {
  const profiles = profilesInStore(s);
  for (const p of profiles.values()) if (p.ownerId === userId) return p;
  const user = usersInStore(s).get(userId);
  const login = (s.data["users.logins"] as Map<string, { email: string; phone: string }> | undefined)?.get(userId);
  const name = user?.name ?? "Engineer";
  let handle = slug(name);
  while (profiles.has(handle) || !isHandle(handle)) handle = `${slug(name)}-${randomBytes(2).toString("hex")}`;
  const p: StoredProfile = {
    ownerId: userId,
    handle,
    name,
    avatarUrl: null,
    headline: null,
    discipline: null,
    subDiscipline: null,
    yearsExperience: null,
    location: null,
    availability: null,
    bio: null,
    skills: [],
    software: [],
    experiences: [],
    education: [],
    certifications: [],
    portfolio: [],
    registration: null,
    // New profiles start visible to verified employers only; the engineer can open them up.
    visibility: "employers",
    privacy: { showEmail: false, showPhone: false, showSalary: false, showEmployer: false },
    email: login?.email ?? "",
    phone: login?.phone ?? "",
    expectedSalary: null,
    cv: null,
  };
  profiles.set(handle, p);
  return p;
}

/** The user's finished upload `key` of `kind` as an OwnFile, or null when it is not theirs. */
function ownedFile(s: Store, userId: string, key: string, kind: UploadKind): OwnFile | null {
  const f = filesInStore(s).get(key);
  return f && f.ownerId === userId && f.kind === kind ? { key, name: f.name } : null;
}

function fieldError(field: string, message: string): FormState {
  return { status: "error", values: {}, errors: { [field]: [message] }, formErrors: [] };
}

/** Apply one step's values to `p`, or say which field is wrong. */
function applyStep(s: Store, p: StoredProfile, step: ProfileStep, values: StepValues[ProfileStep]): FormState | null {
  switch (step) {
    case "basics": {
      const v = values as StepValues["basics"];
      Object.assign(p, { headline: v.headline, discipline: v.discipline, subDiscipline: v.subDiscipline, yearsExperience: v.yearsExperience, location: v.location, bio: v.bio });
      return null;
    }
    case "experience":
      p.experiences = (values as StepValues["experience"]).experiences.map((e) => ({ ...e }));
      return null;
    case "education":
      p.education = (values as StepValues["education"]).education.map((e) => ({ ...e }));
      return null;
    case "skills": {
      const v = values as StepValues["skills"];
      p.skills = [...v.skills];
      p.software = [...v.software];
      return null;
    }
    case "certifications": {
      const v = values as StepValues["certifications"];
      const certs: StoredProfile["certifications"] = [];
      for (const [i, c] of v.certifications.entries()) {
        const file = c.fileKey ? ownedFile(s, p.ownerId, c.fileKey, "certificate") : null;
        if (c.fileKey && !file) return fieldError(`certifications.${i}.fileKey`, "Upload this certificate again.");
        const before = p.certifications.find((o) => o.name === c.name && o.issuer === c.issuer && o.year === c.year);
        certs.push({ name: c.name, issuer: c.issuer, year: c.year, verified: !!before?.verified && (before.file?.key ?? null) === (file?.key ?? null), file });
      }
      const reg = v.registration;
      const same = reg && p.registration && p.registration.body === reg.body && p.registration.number === reg.number;
      p.registration = reg ? { body: reg.body, number: reg.number, verified: !!same && p.registration!.verified } : null;
      p.certifications = certs;
      return null;
    }
    case "portfolio":
      p.portfolio = (values as StepValues["portfolio"]).portfolio.map((x) => ({ ...x }));
      return null;
    case "preferences": {
      const v = values as StepValues["preferences"];
      const cv = v.cvKey ? ownedFile(s, p.ownerId, v.cvKey, "cv") : null;
      if (v.cvKey && !cv) return fieldError("cvKey", "Upload your CV again.");
      p.availability = v.availability;
      p.expectedSalary = v.expectedSalary === null ? null : { amount: v.expectedSalary, currency: "KES" };
      p.cv = cv;
      return null;
    }
  }
}

export class MockProfileService implements ProfileService {
  constructor(protected readonly ctx: MockContext) {}

  async getPublic(handle: string, viewer: CurrentUser | null): Promise<EngineerProfile | null> {
    if (!isHandle(handle)) return null;
    const p = profilesInStore(getStore()).get(handle);
    if (!p || !canSee(p, viewer)) return null;
    const out = filtered(this.ctx, p);
    if (viewer?.id === p.ownerId) out.ownedByViewer = true;
    return out;
  }

  async getOwn(userId: string): Promise<OwnProfile> {
    return ownView(this.ctx, ownStored(getStore(), userId));
  }

  async saveStep<S extends ProfileStep>(userId: string, step: S, values: StepValues[S]): Promise<OwnProfile | FormState> {
    const s = getStore();
    const p = ownStored(s, userId);
    // Work on a copy so a refused save changes nothing.
    const draft: StoredProfile = structuredClone(p);
    const refused = applyStep(s, draft, step, values);
    if (refused) return refused;
    Object.assign(p, draft);
    return ownView(this.ctx, p);
  }

  async setVisibility(userId: string, visibility: Visibility): Promise<OwnProfile> {
    const p = ownStored(getStore(), userId);
    p.visibility = visibility;
    return ownView(this.ctx, p);
  }

  completeness(profile: EngineerProfile): Completeness {
    return scored(this.ctx, profile);
  }
}
