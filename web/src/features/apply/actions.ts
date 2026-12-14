"use server";

import { redirect } from "next/navigation";
import { MIN_COMPLETENESS_TO_APPLY } from "@/contracts/applications";
import { fromZodError, type FormState } from "@/contracts/core";
import { isUploadKey } from "@/contracts/uploads";
import { requireRole, userActionLimit } from "@/lib/auth/guards";
import { href } from "@/lib/routes";
import { getServices } from "@/services";
import { applySchema } from "./schemas";

// applyAction calls requireRole("engineer") as its first statement. The applicant is always the
// session's user, and the CV key is checked to be that user's own `cv` upload: neither comes from
// the form on trust. The service checks again (live job, one application per job, gates).

const MSG = {
  gone: "This job is no longer taking applications.",
  unverified: "Verify your email address before you apply.",
  incomplete: `Your profile must be at least ${MIN_COMPLETENESS_TO_APPLY}% complete before you apply.`,
  noProfileCv: "There is no CV on your profile. Upload one here, or send without a CV.",
  upload: "Upload your CV, or choose another option.",
  busy: "You have sent a lot of applications in a short time. Wait a few minutes and try again.",
} as const;

const fail = (values: Record<string, string>, message: string, field?: string): FormState =>
  field ? { status: "error", values, errors: { [field]: [message] }, formErrors: [] } : { status: "error", values, errors: {}, formErrors: [message] };

/**
 * P04 apply. Gates: an engineer (guard), a live job, a verified email address, a profile at least
 * 60 percent complete. A second application to the same job is refused with a clear message (the
 * service decides, so a double submit cannot make two). Success goes to the confirmation page.
 */
export async function applyAction(slug: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireRole("engineer");
  const raw = (name: string) => {
    const v = fd.get(name);
    return typeof v === "string" ? v : "";
  };
  const services = await getServices();
  const job = typeof slug === "string" && slug.length <= 200 ? await services.jobs.get(slug, user.id) : null;
  const questions = job?.questions ?? [];
  const values: Record<string, string> = { cv: raw("cv"), coverLetter: raw("coverLetter").slice(0, 10_000) };
  for (const q of questions) values[`answers.${q.id}`] = raw(`answers.${q.id}`).slice(0, 5_000);

  if (!job || job.status !== "live") return fail(values, MSG.gone);
  if (!user.emailVerified) return fail(values, MSG.unverified);
  const profile = await services.profiles.getOwn(user.id);
  if (services.profiles.completeness(profile).percent < MIN_COMPLETENESS_TO_APPLY) return fail(values, MSG.incomplete);

  const parsed = applySchema(questions).safeParse({
    cv: values.cv,
    cvKey: raw("cvKey"),
    coverLetter: values.coverLetter,
    answers: Object.fromEntries(questions.map((q) => [q.id, values[`answers.${q.id}`] ?? ""])),
  });
  if (!parsed.success) return fromZodError(parsed.error, values);
  const input = parsed.data;

  let cvKey: string | null = null;
  if (input.cv === "profile") {
    cvKey = profile.own.cv?.key ?? null;
    if (!cvKey) return fail(values, MSG.noProfileCv, "cv");
  } else if (input.cv === "upload") {
    const info = isUploadKey(input.cvKey) ? await services.uploads.get(input.cvKey, user.id) : null;
    if (!info || info.kind !== "cv") return fail(values, MSG.upload, "cvKey");
    cvKey = info.key;
  }

  const limit = userActionLimit("apply", user.id);
  if (!limit.allowed) return fail(values, MSG.busy);

  const result = await services.applications.apply(user.id, job.slug, { cvKey, coverLetter: input.coverLetter, answers: input.answers });
  if ("status" in result && "errors" in result && !("job" in result)) {
    return { ...result, values };
  }
  redirect(href("jobs.apply_done", { slug: job.slug }));
}
