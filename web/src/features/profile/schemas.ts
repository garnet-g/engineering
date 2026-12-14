import "server-only";
import { z } from "zod";
import type { FormState } from "@/contracts/core";
import { DISCIPLINES, LOCATIONS, MAX_SALARY } from "@/contracts/jobs";
import { AVAILABILITY, MAX_ROWS, REGISTRATION_BODIES, type ProfileStep, type StepValues, type Visibility } from "@/contracts/profiles";
import { isUploadKey } from "@/contracts/uploads";
import { ROW_FIELDS, type RowPrefix } from "./fields";

/* Server-side validation for the builder steps (E03). Every text is trimmed plain text with a
   length cap; list steps are validated row by row so errors keep the row's own field names. */

const text = (max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter ${label}.`)
    .max(max, `Keep it to ${max} characters.`);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep it to ${max} characters.`)
    .transform((s) => s || null);
const optionalInt = (min: number, max: number, message: string) =>
  z
    .string()
    .trim()
    .refine((s) => s === "" || (/^\d{1,9}$/.test(s) && Number(s) >= min && Number(s) <= max), message)
    .transform((s) => (s === "" ? null : Number(s)));
const MONTH = /^(19|20)\d{2}-(0[1-9]|1[0-2])$/;
const toIso = (m: string) => `${m}-01T00:00:00Z`;
const year = () => optionalInt(1950, new Date().getUTCFullYear() + 6, "Enter a year such as 2021.");
const optionalKey = z
  .string()
  .trim()
  .refine((s) => s === "" || isUploadKey(s), "Upload the file again.")
  .transform((s) => s || null);

const oneOf = (values: readonly string[], message: string) => z.string().refine((s) => values.includes(s), message);

const basics = z.object({
  headline: text(120, "a headline"),
  discipline: oneOf(Object.values(DISCIPLINES), "Choose your discipline."),
  subDiscipline: optionalText(60),
  yearsExperience: optionalInt(0, 60, "Enter a number of years from 0 to 60."),
  location: oneOf(Object.values(LOCATIONS), "Choose where you are based."),
  bio: optionalText(2000),
});

const experienceRow = z
  .object({
    title: text(100, "the job title"),
    employer: text(100, "the employer"),
    location: optionalText(60),
    start: z.string().trim().regex(MONTH, "Enter the month you started, such as 2021-03."),
    end: z
      .string()
      .trim()
      .refine((s) => s === "" || MONTH.test(s), "Enter the month you left, or leave it empty."),
    summary: optionalText(1000),
  })
  .superRefine((r, ctx) => {
    if (r.end && MONTH.test(r.start) && r.end < r.start) ctx.addIssue({ code: "custom", path: ["end"], message: "The end must be after the start." });
  })
  .transform((r) => ({ ...r, start: toIso(r.start), end: r.end ? toIso(r.end) : null }));

const educationRow = z.object({
  institution: text(120, "the school or university"),
  qualification: text(80, "the qualification"),
  field: optionalText(80),
  year: year(),
});

const certificateRow = z.object({
  name: text(120, "the certificate"),
  issuer: text(120, "who issued it"),
  year: year(),
  fileKey: optionalKey,
});

const portfolioRow = z.object({
  title: text(100, "a title"),
  description: optionalText(500),
  url: z
    .string()
    .trim()
    .max(300, "Keep the link to 300 characters.")
    .refine((s) => {
      if (!s) return true;
      try {
        const u = new URL(s);
        return (u.protocol === "https:" || u.protocol === "http:") && !!u.hostname;
      } catch {
        return false;
      }
    }, "Enter a link that starts with https://")
    .transform((s) => s || null),
});

/** "a, b\nc" -> ["a","b","c"]: trimmed, no blanks, no repeats (any case), each and the list capped. */
const list = (label: string, maxItems: number, maxLen: number) =>
  z
    .string()
    .max(3000, `Keep the ${label} shorter.`)
    .transform((s) => {
      const out: string[] = [];
      for (const raw of s.split(/[,\n]/)) {
        const item = raw.trim();
        if (item && !out.some((o) => o.toLowerCase() === item.toLowerCase())) out.push(item);
      }
      return out;
    })
    .refine((a) => a.length <= maxItems, `Choose up to ${maxItems} ${label}.`)
    .refine((a) => a.every((x) => x.length <= maxLen), `Keep each of the ${label} to ${maxLen} characters.`);

const skills = z.object({ skills: list("skills", 30, 40), software: list("software tools", 30, 40) });

const registration = z
  .object({
    body: z.string().refine((s) => s === "" || Object.hasOwn(REGISTRATION_BODIES, s), "Choose a registration body."),
    number: z
      .string()
      .trim()
      .max(30, "Keep it to 30 characters.")
      .refine((s) => s === "" || /^[A-Za-z0-9][A-Za-z0-9/ -]*$/.test(s), "Use letters, numbers, slashes and hyphens."),
  })
  .superRefine((r, ctx) => {
    if (r.body && !r.number) ctx.addIssue({ code: "custom", path: ["number"], message: "Enter your registration number." });
    if (!r.body && r.number) ctx.addIssue({ code: "custom", path: ["body"], message: "Choose the body you are registered with." });
  })
  .transform((r) => (r.body ? { body: r.body, number: r.number } : null));

const preferences = z.object({
  availability: oneOf(AVAILABILITY, "Say when you can start."),
  expectedSalary: optionalInt(0, MAX_SALARY, "Enter a monthly amount in KES, numbers only."),
  cvKey: optionalKey,
});

export const visibilitySchema = z.object({ visibility: z.enum(["public", "employers", "hidden"] satisfies Visibility[]) });

export type Parsed<S extends ProfileStep> = { ok: true; data: StepValues[S]; values: Record<string, string> } | { ok: false; state: FormState };

const str = (fd: FormData, name: string) => {
  const v = fd.get(name);
  return typeof v === "string" ? v : "";
};

/** Every string field whose name is in `names` or starts with one of `prefixes` (files ignored). */
function echo(fd: FormData, names: readonly string[], prefixes: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of fd.entries()) {
    if (typeof v !== "string" || k.length > 80) continue;
    if (names.includes(k) || prefixes.some((p) => k.startsWith(`${p}.`))) out[k] = v.slice(0, 5000);
  }
  return out;
}

function zodErrors(err: z.ZodError, prefix = ""): Record<string, string[]> {
  const errors: Record<string, string[]> = {};
  for (const issue of err.issues) {
    const key = prefix + issue.path.map(String).join(".");
    (errors[key || "form"] ??= []).push(issue.message);
  }
  return errors;
}

/**
 * The rows of a list step, by the index in their field names (`experiences.3.title`). A row with
 * every field blank, or with `remove` ticked, is dropped. Errors keep the row's own names.
 */
function rows<T>(fd: FormData, prefix: RowPrefix, schema: z.ZodType<T>): { data: T[]; errors: Record<string, string[]>; tooMany: boolean } {
  const indexes = new Set<number>();
  const re = new RegExp(`^${prefix}\\.(\\d{1,2})\\.`);
  for (const k of fd.keys()) {
    const m = re.exec(k);
    if (m) indexes.add(Number(m[1]));
  }
  const data: T[] = [];
  const errors: Record<string, string[]> = {};
  for (const i of [...indexes].sort((a, b) => a - b)) {
    if (str(fd, `${prefix}.${i}.remove`)) continue;
    const raw = Object.fromEntries(ROW_FIELDS[prefix].map((f) => [f, str(fd, `${prefix}.${i}.${f}`)]));
    if (ROW_FIELDS[prefix].every((f) => f === "fileName" || !raw[f]!.trim())) continue;
    const parsed = schema.safeParse(raw);
    if (parsed.success) data.push(parsed.data);
    else Object.assign(errors, zodErrors(parsed.error, `${prefix}.${i}.`));
  }
  return { data, errors, tooMany: data.length > MAX_ROWS };
}

function failed(values: Record<string, string>, errors: Record<string, string[]>, formErrors: string[] = []): { ok: false; state: FormState } {
  const { form, ...fields } = errors;
  return { ok: false, state: { status: "error", values, errors: fields, formErrors: [...formErrors, ...(form ?? [])] } };
}

const TOO_MANY = `Keep it to ${MAX_ROWS} entries.`;

/** Validate one step's form. The step must already be known (isProfileStep). */
export function parseStep<S extends ProfileStep>(step: S, fd: FormData): Parsed<S> {
  const ok = (data: unknown, values: Record<string, string>) => ({ ok: true, data, values }) as Parsed<S>;
  switch (step) {
    case "basics": {
      const values = echo(fd, Object.keys(basics.shape), []);
      const r = basics.safeParse(values);
      return r.success ? ok(r.data, values) : failed(values, zodErrors(r.error));
    }
    case "skills": {
      const values = echo(fd, ["skills", "software"], []);
      const r = skills.safeParse({ skills: values.skills ?? "", software: values.software ?? "" });
      return r.success ? ok(r.data, values) : failed(values, zodErrors(r.error));
    }
    case "preferences": {
      const values = echo(fd, ["availability", "expectedSalary", "cvKey", "cvName"], []);
      const r = preferences.safeParse({ availability: values.availability ?? "", expectedSalary: values.expectedSalary ?? "", cvKey: values.cvKey ?? "" });
      return r.success ? ok(r.data, values) : failed(values, zodErrors(r.error));
    }
    case "experience":
    case "education":
    case "portfolio": {
      const prefix = ({ experience: "experiences", education: "education", portfolio: "portfolio" } as const)[step as "experience"];
      const values = echo(fd, [], [prefix]);
      const schema = { experiences: experienceRow, education: educationRow, portfolio: portfolioRow }[prefix] as z.ZodType<unknown>;
      const r = rows(fd, prefix, schema);
      if (Object.keys(r.errors).length || r.tooMany) return failed(values, r.errors, r.tooMany ? [TOO_MANY] : []);
      return ok({ [prefix]: r.data }, values);
    }
    case "certifications": {
      const values = echo(fd, [], ["certifications", "registration"]);
      const reg = registration.safeParse({ body: str(fd, "registration.body"), number: str(fd, "registration.number") });
      const r = rows(fd, "certifications", certificateRow);
      const errors = { ...r.errors, ...(reg.success ? {} : zodErrors(reg.error, "registration.")) };
      if (Object.keys(errors).length || r.tooMany || !reg.success) return failed(values, errors, r.tooMany ? [TOO_MANY] : []);
      return ok({ registration: reg.data, certifications: r.data }, values);
    }
  }
  return failed({}, { form: ["This step does not exist."] });
}
