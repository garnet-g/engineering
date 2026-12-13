"use server";

import { requireRole } from "@/lib/auth/guards";
import { getServices } from "@/services";

const MAX_ID = 64;

/**
 * Save or unsave a job for the signed-in engineer; returns the new state. Signed out (or the
 * session ended): redirect to login, coming back to the page it was used on. Another role: the 403
 * page. A job that is unknown, not live (draft, expired, closed, removed) or a malformed id:
 * `not_found`, the same answer for all, so nothing about hidden jobs leaks.
 */
export async function toggleSavedAction(jobId: string): Promise<{ saved: boolean } | { error: "not_found" }> {
  const user = await requireRole("engineer");
  if (typeof jobId !== "string" || !jobId || jobId.length > MAX_ID) return { error: "not_found" };
  const result = await (await getServices()).jobs.toggleSaved(user.id, jobId);
  return result ?? { error: "not_found" };
}
