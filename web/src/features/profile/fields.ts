import type { Completeness, OwnProfile, ProfileStep } from "@/contracts/profiles";
import type { FormState } from "@/contracts/core";

/* Builder step metadata and the flat form values each step renders from. Zod-free and
   framework-free: the step form (client) and the actions (server) both use it. */

export const STEP_INFO: Readonly<Record<ProfileStep, { title: string; intro: string }>> = {
  basics: { title: "Basics", intro: "Who you are and the work you do. This is the top of your profile." },
  experience: { title: "Experience", intro: "Your jobs, newest first. Leave the end date empty for the job you have now." },
  education: { title: "Education", intro: "Degrees, diplomas and other qualifications." },
  skills: { title: "Skills", intro: "What you are good at and the software you use. Separate them with commas." },
  certifications: { title: "Certifications", intro: "Your professional registration and any certificates. Employers see a badge once we check them." },
  portfolio: { title: "Portfolio", intro: "Projects you are proud of. Add a link if the work is online." },
  preferences: { title: "Preferences", intro: "When you can start, the pay you expect, and the CV you apply with." },
};

/** Steps whose form is a list of rows (each row can be removed; one blank row adds another). */
export const LIST_STEPS: ReadonlySet<ProfileStep> = new Set(["experience", "education", "certifications", "portfolio"]);

/** Row fields for each list step, in form order. */
export const ROW_FIELDS = {
  experiences: ["title", "employer", "location", "start", "end", "summary"],
  education: ["institution", "qualification", "field", "year"],
  certifications: ["name", "issuer", "year", "fileKey", "fileName"],
  portfolio: ["title", "description", "url"],
} as const;

export type RowPrefix = keyof typeof ROW_FIELDS;

/** What a save returns: the form state plus, after a save, the new completeness and when it saved. */
export type StepState = FormState & { completeness?: Completeness; savedAt?: number };

const month = (iso: string | null): string => (iso ? iso.slice(0, 7) : "");
const num = (n: number | null): string => (n === null ? "" : String(n));

/** The profile's current values for one step, as the flat strings the form renders. */
export function stepValues(step: ProfileStep, p: OwnProfile): Record<string, string> {
  const v: Record<string, string> = {};
  switch (step) {
    case "basics":
      Object.assign(v, {
        headline: p.headline ?? "",
        discipline: p.discipline ?? "",
        subDiscipline: p.subDiscipline ?? "",
        yearsExperience: num(p.yearsExperience),
        location: p.location ?? "",
        bio: p.bio ?? "",
      });
      break;
    case "experience":
      p.experiences.forEach((e, i) => {
        Object.assign(v, {
          [`experiences.${i}.title`]: e.title,
          [`experiences.${i}.employer`]: p.own.employers[i] ?? e.employer ?? "",
          [`experiences.${i}.location`]: e.location ?? "",
          [`experiences.${i}.start`]: month(e.start),
          [`experiences.${i}.end`]: month(e.end),
          [`experiences.${i}.summary`]: e.summary ?? "",
        });
      });
      break;
    case "education":
      p.education.forEach((e, i) => {
        Object.assign(v, {
          [`education.${i}.institution`]: e.institution,
          [`education.${i}.qualification`]: e.qualification,
          [`education.${i}.field`]: e.field ?? "",
          [`education.${i}.year`]: num(e.year),
        });
      });
      break;
    case "skills":
      v.skills = p.skills.join(", ");
      v.software = p.software.join(", ");
      break;
    case "certifications":
      v["registration.body"] = p.registration?.body ?? "";
      v["registration.number"] = p.registration?.number ?? "";
      if (p.registration?.verified) v["registration.verified"] = "1";
      p.certifications.forEach((c, i) => {
        const file = p.own.certificateFiles[i] ?? null;
        Object.assign(v, {
          [`certifications.${i}.name`]: c.name,
          [`certifications.${i}.issuer`]: c.issuer,
          [`certifications.${i}.year`]: num(c.year),
          [`certifications.${i}.fileKey`]: file?.key ?? "",
          [`certifications.${i}.fileName`]: file?.name ?? "",
          ...(c.verified ? { [`certifications.${i}.verified`]: "1" } : {}),
        });
      });
      break;
    case "portfolio":
      p.portfolio.forEach((x, i) => {
        Object.assign(v, { [`portfolio.${i}.title`]: x.title, [`portfolio.${i}.description`]: x.description ?? "", [`portfolio.${i}.url`]: x.url ?? "" });
      });
      break;
    case "preferences":
      Object.assign(v, {
        availability: p.availability ?? "",
        expectedSalary: p.own.expectedSalary ? String(p.own.expectedSalary.amount) : "",
        cvKey: p.own.cv?.key ?? "",
        cvName: p.own.cv?.name ?? "",
      });
      break;
  }
  return v;
}

/** Row indexes present in `values` for a list (sorted), e.g. [0, 1, 3]. */
export function rowIndexes(values: Record<string, string>, prefix: RowPrefix): number[] {
  const seen = new Set<number>();
  const re = new RegExp(`^${prefix}\\.(\\d{1,2})\\.`);
  for (const k of Object.keys(values)) {
    const m = re.exec(k);
    if (m) seen.add(Number(m[1]));
  }
  return [...seen].sort((a, b) => a - b);
}
