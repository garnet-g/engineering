import type { ISODate, Money } from "@/contracts/core";

/**
 * Who may open an engineer's profile page: `public` anyone; `employers` signed-in members of a
 * verified company only; `hidden` nobody but the engineer (employers still see the full profile on
 * applications the engineer sent them). Anyone else gets 404, never 403.
 */
export type Visibility = "public" | "employers" | "hidden";

export const VISIBILITY_LABELS: Readonly<Record<Visibility, string>> = {
  public: "Anyone",
  employers: "Verified employers only",
  hidden: "Only you",
};

/** The profile builder's steps (E03), in order. */
export type ProfileStep = "basics" | "experience" | "education" | "skills" | "certifications" | "portfolio" | "preferences";

export const PROFILE_STEPS: readonly ProfileStep[] = ["basics", "experience", "education", "skills", "certifications", "portfolio", "preferences"];

/** How complete a profile is (0..100) and which steps still need something, with a short label each. */
export type Completeness = { percent: number; missing: { step: ProfileStep; label: string }[] };

/**
 * A job. `end` null means current. `employer` is absent on the current job when the engineer has not
 * turned on "show current employer" (past employers are always shown).
 */
export type Experience = {
  title: string;
  employer?: string;
  location: string | null;
  start: ISODate;
  end: ISODate | null;
  summary: string | null;
};

export type Education = { institution: string; qualification: string; field: string | null; year: number | null };

export type Certification = { name: string; issuer: string; year: number | null; verified: boolean };

/** A piece of work. `url` is an http(s) link or null; pages never link anything else. */
export type PortfolioItem = { title: string; description: string | null; url: string | null };

/** Professional registration, e.g. { body: "EBK", number: "A1234", verified: true }. */
export type Registration = { body: string; number: string; verified: boolean };

/**
 * An engineer's profile as one viewer may see it. Services return it already filtered: a field the
 * engineer has not chosen to show (email, phone, expected salary, current employer) is absent, not
 * blank, so a page that renders whatever is present can never leak it. All text is plain text.
 */
export type EngineerProfile = {
  handle: string;
  name: string;
  avatarUrl: string | null;
  headline: string | null;
  discipline: string | null;
  subDiscipline: string | null;
  yearsExperience: number | null;
  location: string | null;
  /** Shown as written, e.g. "Available now", "One month notice". */
  availability: string | null;
  bio: string | null;
  skills: string[];
  software: string[];
  experiences: Experience[];
  education: Education[];
  certifications: Certification[];
  portfolio: PortfolioItem[];
  registration: Registration | null;
  completeness: Completeness;
  visibility: Visibility;
  /** True only when the viewer is the profile's owner (pages show an owner note; it grants nothing). */
  ownedByViewer?: true;
  /** Present only when the engineer shows it. */
  email?: string;
  phone?: string;
  expectedSalary?: Money;
};

/** Handles are lower-case letters, digits and single hyphens, 2..60 characters. */
export const HANDLE_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_HANDLE = 60;

export function isHandle(v: unknown): v is string {
  return typeof v === "string" && v.length >= 2 && v.length <= MAX_HANDLE && HANDLE_PATTERN.test(v);
}

export function isProfileStep(v: unknown): v is ProfileStep {
  return typeof v === "string" && (PROFILE_STEPS as readonly string[]).includes(v);
}

/**
 * The engineer's own profile for the builder (E02, E03). The EngineerProfile part is exactly what
 * the public page would show (a true preview: hidden fields absent); `own` holds what only the
 * owner may see and edit. Never given to anyone but the owner.
 */
export type OwnProfile = EngineerProfile & {
  own: {
    email: string;
    phone: string;
    expectedSalary: Money | null;
    /** Every job's employer, current one included, in the order of `experiences`. */
    employers: string[];
    /** The CV applications can use. */
    cv: OwnFile | null;
    /** The file behind each certificate, in the order of `certifications` (null: none). */
    certificateFiles: (OwnFile | null)[];
  };
};

/** One of the owner's stored files: its upload key and display name. */
export type OwnFile = { key: string; name: string };

/** Professional bodies an engineer can be registered with. */
export const REGISTRATION_BODIES = { EBK: "Engineers Board of Kenya (EBK)", IEK: "Institution of Engineers of Kenya (IEK)" } as const;
export type RegistrationBody = keyof typeof REGISTRATION_BODIES;

/** When the engineer can start (preferences step). */
export const AVAILABILITY = ["Available now", "Two weeks notice", "One month notice", "Three months notice", "Not looking right now"] as const;

/** Most rows a list step keeps (experience, education, certificates, portfolio). */
export const MAX_ROWS = 20;

/** Validated values for each builder step (ProfileService.saveStep). Text is trimmed plain text. */
export type StepValues = {
  basics: { headline: string; discipline: string; subDiscipline: string | null; yearsExperience: number | null; location: string; bio: string | null };
  experience: { experiences: { title: string; employer: string; location: string | null; start: ISODate; end: ISODate | null; summary: string | null }[] };
  education: { education: Education[] };
  skills: { skills: string[]; software: string[] };
  certifications: {
    registration: { body: string; number: string } | null;
    certifications: { name: string; issuer: string; year: number | null; fileKey: string | null }[];
  };
  portfolio: { portfolio: PortfolioItem[] };
  preferences: { availability: string; expectedSalary: number | null; cvKey: string | null };
};
