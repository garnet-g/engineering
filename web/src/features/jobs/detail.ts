import "server-only";
import { cache } from "react";
import type { JobDetail, JobStatus } from "@/contracts/jobs";
import { getServices } from "@/services";

/** Statuses shown as "gone" (410) rather than hidden (404). */
export function isGone(status: JobStatus | "removed" | null): boolean {
  return status === "expired" || status === "closed" || status === "removed";
}

/** The job for this request, fetched once for metadata and page together. Viewer is anonymous until Task 5. */
export const loadJob = cache(async (slug: string): Promise<JobDetail | null> => (await getServices()).jobs.get(slug, null));

export const loadJobStatus = cache(async (slug: string) => (await getServices()).jobs.status(slug));
