import "server-only";
import type { CurrentUser } from "@/contracts/auth";
import { isHandle, PROFILE_STEPS, type Completeness, type EngineerProfile, type ProfileStep } from "@/contracts/profiles";
import type { ProfileService } from "@/contracts/services";
import { buildProfiles, type StoredProfile } from "../fixtures/profiles";
import type { MockContext } from "../index";
import { getStore, registerSeed, type Store } from "../store";

registerSeed("profiles", (s) => {
  s.data["profiles"] = new Map(buildProfiles().map((p) => [p.handle, p]));
});

/** The stored profiles by handle (shared, mutable). For mock services and tests only. */
export function profilesInStore(s: Store): Map<string, StoredProfile> {
  return s.data["profiles"] as Map<string, StoredProfile>;
}

// Helpers live outside the class: every class method must be a ProfileService method (see endpoints.test).

const STEP_CHECKS: Record<ProfileStep, [done: (p: StoredProfile) => boolean, label: string]> = {
  basics: [(p) => !!(p.headline && p.discipline && p.location), "Add a headline, discipline and location"],
  experience: [(p) => p.experiences.length > 0, "Add your work experience"],
  education: [(p) => p.education.length > 0, "Add your education"],
  skills: [(p) => p.skills.length >= 3, "Add at least three skills"],
  certifications: [(p) => !!p.registration || p.certifications.length > 0, "Add your registration or a certificate"],
  portfolio: [(p) => p.portfolio.length > 0, "Add a piece of work"],
  preferences: [(p) => !!p.availability, "Say when you can start"],
};

/** Each of the seven steps counts equally. */
export function completenessOf(p: StoredProfile): Completeness {
  const missing = PROFILE_STEPS.filter((step) => !STEP_CHECKS[step][0](p)).map((step) => ({ step, label: STEP_CHECKS[step][1] }));
  return { percent: Math.round(((PROFILE_STEPS.length - missing.length) / PROFILE_STEPS.length) * 100), missing };
}

/** May `viewer` open this profile page? The owner always; otherwise by visibility. */
function canSee(p: StoredProfile, viewer: CurrentUser | null): boolean {
  if (viewer && viewer.id === p.ownerId) return true;
  if (p.visibility === "public") return true;
  if (p.visibility === "employers") return !!viewer && viewer.role === "employer" && viewer.company?.verified === true;
  return false;
}

/** The profile as pages may see it: copies only, and the fields the engineer hides left out entirely. */
function filtered(p: StoredProfile): EngineerProfile {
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
    experiences: p.experiences.map(({ employer, ...rest }) =>
      rest.end === null && !p.privacy.showEmployer ? { ...rest } : { ...rest, employer },
    ),
    education: p.education.map((e) => ({ ...e })),
    certifications: p.certifications.map((c) => ({ ...c })),
    portfolio: p.portfolio.map((x) => ({ ...x })),
    registration: p.registration && { ...p.registration },
    completeness: completenessOf(p),
    visibility: p.visibility,
  };
  if (p.privacy.showEmail) out.email = p.email;
  if (p.privacy.showPhone) out.phone = p.phone;
  if (p.privacy.showSalary) out.expectedSalary = { ...p.expectedSalary };
  return out;
}

export class MockProfileService implements ProfileService {
  constructor(protected readonly ctx: MockContext) {}

  async getPublic(handle: string, viewer: CurrentUser | null): Promise<EngineerProfile | null> {
    if (!isHandle(handle)) return null;
    const p = profilesInStore(getStore()).get(handle);
    if (!p || !canSee(p, viewer)) return null;
    const out = filtered(p);
    if (viewer?.id === p.ownerId) out.ownedByViewer = true;
    return out;
  }
}
