"use server";

import { notFound, redirect } from "next/navigation";
import { isProfileStep, PROFILE_STEPS, type ProfileStep } from "@/contracts/profiles";
import { requireRole, userActionLimit } from "@/lib/auth/guards";
import { href } from "@/lib/routes";
import { getServices } from "@/services";
import { stepValues, type StepState } from "./fields";
import { parseStep, visibilitySchema } from "./schemas";

// Every action here calls requireRole("engineer") as its first statement. The user always comes
// from the session: no user id, handle or file owner is ever read from the form. File keys are
// checked against the signed-in user by the profile service.

const isState = (v: unknown): v is { status: string; errors: Record<string, string[]> } =>
  typeof v === "object" && v !== null && "status" in v && "errors" in v && !("own" in v);

/**
 * E03: save one builder step. `step` is bound by the page but arrives from the browser, so an
 * unknown step is a 404. On success returns the saved values, the new completeness and a time for
 * the "Saved" tick; "Save and continue" (`then=next`) goes on to the next step (or the overview).
 */
export async function saveStepAction(step: string, _prev: StepState, fd: FormData): Promise<StepState> {
  const user = await requireRole("engineer");
  if (!isProfileStep(step)) notFound();
  const autosave: Record<string, string> = fd.get("autosave") === "1" ? { autosave: "1" } : {};

  const limit = userActionLimit("profileSave", user.id);
  if (!limit.allowed) return { status: "error", values: {}, errors: {}, formErrors: ["You are saving very quickly. Wait a minute and try again."] };

  const parsed = parseStep(step, fd);
  if (!parsed.ok) return { ...parsed.state, values: { ...parsed.state.values, ...autosave } };

  const services = await getServices();
  const saved = await services.profiles.saveStep(user.id, step, parsed.data);
  if (isState(saved)) return { status: "error", values: { ...parsed.values, ...autosave }, errors: saved.errors, formErrors: (saved as StepState).formErrors ?? [] };

  if (fd.get("then") === "next") redirect(nextStepHref(step));
  return {
    status: "ok",
    values: { ...stepValues(step, saved), ...autosave },
    errors: {},
    formErrors: [],
    message: "Saved",
    completeness: services.profiles.completeness(saved),
    savedAt: Date.now(),
  };
}

function nextStepHref(step: ProfileStep): string {
  const next = PROFILE_STEPS[PROFILE_STEPS.indexOf(step) + 1];
  return next ? href("profiles.edit_step", { step: next }) : href("profiles.overview", {}, { saved: "1" });
}

/** E02: who may open the profile page. Back to the overview with a confirmation. */
export async function visibilityAction(fd: FormData): Promise<void> {
  const user = await requireRole("engineer");
  const parsed = visibilitySchema.safeParse({ visibility: fd.get("visibility") });
  if (!parsed.success) redirect(href("profiles.overview"));
  await (await getServices()).profiles.setVisibility(user.id, parsed.data.visibility);
  redirect(href("profiles.overview", {}, { saved: "visibility" }));
}
