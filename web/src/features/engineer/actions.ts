"use server";

import { notFound, redirect } from "next/navigation";
import { isAlertFrequency, MAX_ALERTS } from "@/contracts/alerts";
import type { FormState } from "@/contracts/core";
import { requireRole, userActionLimit } from "@/lib/auth/guards";
import { href } from "@/lib/routes";
import { getServices } from "@/services";
import { ALERT_FIELDS, filtersFromForm } from "./alerts";

// Every action here calls requireRole("engineer") as its first statement. The user is always the
// session's; ids arrive from the browser (bound arguments), are checked for shape, and the service
// scopes every read and change to that user: someone else's application or alert is "not found".

/** Record ids: letters, digits, `-` and `_`, at most 64 characters. */
const ID = /^[A-Za-z0-9_-]{1,64}$/;

function checkedId(id: unknown): string {
  if (typeof id !== "string" || !ID.test(id)) notFound();
  return id;
}

const BUSY = "You have made a lot of changes in a short time. Wait a few minutes and try again.";

function tooMany(): never {
  redirect(href("errors.too_many"));
}

/**
 * Withdraw one of the engineer's applications (E04/E05), after the confirmation step on the
 * application page. Someone else's or an unknown application: 404. Already withdrawn: nothing
 * changes (idempotent). Rejected or hired: unchanged, and the page says it can no longer be withdrawn.
 */
export async function withdrawAction(id: string): Promise<void> {
  const user = await requireRole("engineer");
  const appId = checkedId(id);
  if (!userActionLimit("withdraw", user.id).allowed) tooMany();
  const app = await (await getServices()).applications.withdraw(user.id, appId);
  if (!app) notFound();
  redirect(href("jobs.my_application", { id: appId }, { done: app.status === "withdrawn" ? "withdrawn" : "final" }));
}

/**
 * Create a job alert (E07). Filters are rebuilt from the known search fields with parseJobFilters
 * (never stored raw); frequency must be daily or weekly; at most MAX_ALERTS per engineer.
 */
export async function createAlertAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireRole("engineer");
  const values: Record<string, string> = {};
  for (const name of [...ALERT_FIELDS, "frequency"]) {
    const v = fd.get(name);
    if (typeof v === "string") values[name] = v.slice(0, 200);
  }
  const frequency = values.frequency;
  if (!isAlertFrequency(frequency)) {
    return { status: "error", values, errors: { frequency: ["Choose how often to hear about new jobs."] }, formErrors: [] };
  }
  if (!userActionLimit("alertChange", user.id).allowed) return { status: "error", values, errors: {}, formErrors: [BUSY] };
  const services = await getServices();
  if ((await services.jobs.alerts(user.id)).length >= MAX_ALERTS) {
    return { status: "error", values, errors: {}, formErrors: [`You have ${MAX_ALERTS} alerts, the most you can keep. Delete one to add another.`] };
  }
  const result = await services.jobs.createAlert(user.id, filtersFromForm(fd), frequency);
  if ("formErrors" in result) return { ...result, values };
  redirect(href("jobs.alerts", {}, { done: "created" }));
}

/** Pause or resume one of the engineer's alerts. Someone else's or unknown: 404. */
export async function toggleAlertAction(id: string): Promise<void> {
  const user = await requireRole("engineer");
  const alertId = checkedId(id);
  if (!userActionLimit("alertChange", user.id).allowed) tooMany();
  const alert = await (await getServices()).jobs.toggleAlert(user.id, alertId);
  if (!alert) notFound();
  redirect(href("jobs.alerts", {}, { done: alert.active ? "resumed" : "paused" }));
}

/** Delete one of the engineer's alerts. Someone else's or unknown: 404. */
export async function deleteAlertAction(id: string): Promise<void> {
  const user = await requireRole("engineer");
  const alertId = checkedId(id);
  if (!userActionLimit("alertChange", user.id).allowed) tooMany();
  if (!(await (await getServices()).jobs.deleteAlert(user.id, alertId))) notFound();
  redirect(href("jobs.alerts", {}, { done: "deleted" }));
}

/** Remove a job from the engineer's saved jobs (any job status). Removing one not saved changes nothing. */
export async function unsaveAction(jobId: string): Promise<void> {
  const user = await requireRole("engineer");
  const id = checkedId(jobId);
  if (!userActionLimit("savedChange", user.id).allowed) tooMany();
  await (await getServices()).jobs.unsave(user.id, id);
  redirect(href("jobs.saved", {}, { done: "removed" }));
}
