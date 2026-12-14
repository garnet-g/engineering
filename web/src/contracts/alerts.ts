import type { ISODate } from "./core";
import type { JobFilters } from "./jobs";

/** How often an alert emails its new jobs. */
export type AlertFrequency = "daily" | "weekly";

export const ALERT_FREQUENCIES: Readonly<Record<AlertFrequency, string>> = { daily: "Daily", weekly: "Weekly" };

/**
 * A saved search that emails new matching jobs (E07). `filters` are stored as parsed by
 * `parseJobFilters` with `page` 1 and `sort` "newest" (they do not affect which jobs match).
 * A paused alert (`active` false) sends nothing.
 */
export type Alert = { id: string; filters: JobFilters; frequency: AlertFrequency; active: boolean; createdAt: ISODate };

/** Most alerts one engineer may keep. */
export const MAX_ALERTS = 20;

export function isAlertFrequency(v: unknown): v is AlertFrequency {
  return typeof v === "string" && Object.hasOwn(ALERT_FREQUENCIES, v);
}
