"use server";

import { fromZodError, type FormState } from "@/contracts/core";
import { publicActionGuard } from "@/lib/auth/guards";
import { getServices } from "@/services";
import { HONEYPOT } from "@/contracts/site";
import { contactSchema, isJobSlug, topicFrom } from "./schemas";

const FIELDS = ["name", "email", "topic", "job", "message"] as const;

const THANKS: FormState = { status: "ok", values: {}, errors: {}, formErrors: [], message: "Thank you. We have your message and will reply by email." };

function minutes(seconds: number): string {
  const n = Math.max(1, Math.ceil(seconds / 60));
  return `${n} minute${n === 1 ? "" : "s"}`;
}

/**
 * The contact form (P11). Anyone may send it, at most 5 times per 10 minutes per client
 * (publicActionGuard). A filled honeypot gets the thank-you and nothing is sent. Topic falls back to
 * "general"; a job slug is kept only on a report and only when that job's page exists (live,
 * expired or closed). The client's address goes to the backend so it can throttle too.
 */
export async function contactAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const gate = await publicActionGuard("contact");
  const values: Record<string, string> = {};
  for (const f of FIELDS) {
    const v = fd.get(f);
    if (typeof v === "string") values[f] = v;
  }
  if (!gate.allowed) {
    return { status: "error", values, errors: {}, formErrors: [`Too many messages. Try again in ${minutes(gate.retryAfter)}.`] };
  }
  const trap = fd.get(HONEYPOT);
  if (typeof trap === "string" && trap.trim() !== "") return THANKS;

  const parsed = contactSchema.safeParse(values);
  if (!parsed.success) return fromZodError(parsed.error, values);

  const topic = topicFrom(values.topic);
  try {
    const services = await getServices();
    let job: string | null = null;
    if (topic === "report" && isJobSlug(values.job) && (await services.jobs.get(values.job, null))) job = values.job;
    await services.admin.submitContact({ ...parsed.data, topic, job, userId: gate.user?.id ?? null }, gate.clientIp);
  } catch {
    return { status: "error", values, errors: {}, formErrors: ["We could not send your message just now. Try again in a minute."] };
  }
  return THANKS;
}
