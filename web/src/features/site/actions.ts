"use server";

import { fromZodError, type FormState } from "@/contracts/core";
import { optionalUser } from "@/lib/auth/guards";
import { getServices } from "@/services";
import { contactSchema, isJobSlug, topicFrom } from "./schemas";

const FIELDS = ["name", "email", "topic", "job", "message"] as const;

/**
 * The contact form (P11). Anyone may send it. Topic falls back to "general"; a job slug is kept
 * only on a report and only when that job's page exists (live, expired or closed). On success the form is cleared and thanked.
 */
export async function contactAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await optionalUser();
  const values: Record<string, string> = {};
  for (const f of FIELDS) {
    const v = fd.get(f);
    if (typeof v === "string") values[f] = v;
  }
  const parsed = contactSchema.safeParse(values);
  if (!parsed.success) return fromZodError(parsed.error, values);

  const topic = topicFrom(values.topic);
  try {
    const services = await getServices();
    let job: string | null = null;
    if (topic === "report" && isJobSlug(values.job) && (await services.jobs.get(values.job, null))) job = values.job;
    await services.admin.submitContact({ ...parsed.data, topic, job, userId: user?.id ?? null });
  } catch {
    return { status: "error", values, errors: {}, formErrors: ["We could not send your message just now. Try again in a minute."] };
  }
  return { status: "ok", values: {}, errors: {}, formErrors: [], message: "Thank you. We have your message and will reply by email." };
}
