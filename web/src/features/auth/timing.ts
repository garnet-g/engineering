import "server-only";

const DEFAULT_FLOOR_MS = 400;
const MAX_FLOOR_MS = 5000;

/**
 * The least time a sign-in, sign-up or reset request takes (env AUTH_TIMING_FLOOR_MS, default 400,
 * 0..5000). Known and unknown accounts then answer in about the same time, so timing does not
 * reveal which addresses have accounts.
 */
export function timingFloorMs(): number {
  const raw = process.env.AUTH_TIMING_FLOOR_MS?.trim() ?? "";
  if (!/^\d{1,4}$/.test(raw)) return DEFAULT_FLOOR_MS;
  return Math.min(Number(raw), MAX_FLOOR_MS);
}

/** Run `work`, then wait until at least timingFloorMs() has passed, whether it succeeded or threw. */
export async function withFloor<T>(work: () => Promise<T>): Promise<T> {
  const floor = timingFloorMs();
  const start = performance.now();
  const settle = async () => {
    const left = floor - (performance.now() - start);
    if (left > 0) await new Promise((r) => setTimeout(r, left));
  };
  try {
    const value = await work();
    await settle();
    return value;
  } catch (e) {
    await settle();
    throw e;
  }
}
