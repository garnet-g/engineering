export const SCENARIO_FLAGS = [
  "email_unverified",
  "phone_unverified",
  "profile_low",
  "twofa",
  "rate_limited",
  "expired_job",
  "empty_lists",
  "server_error",
] as const;

export type ScenarioFlag = (typeof SCENARIO_FLAGS)[number];

/** Parse the `dev_scenario` cookie (comma separated). Unknown values are dropped. */
export function parseScenarioCookie(v: string | undefined): Set<ScenarioFlag> {
  const out = new Set<ScenarioFlag>();
  if (!v) return out;
  let raw = v;
  try {
    raw = decodeURIComponent(v);
  } catch {
    /* keep the raw value */
  }
  for (const part of raw.split(",")) {
    const flag = part.trim();
    if ((SCENARIO_FLAGS as readonly string[]).includes(flag)) out.add(flag as ScenarioFlag);
  }
  return out;
}
