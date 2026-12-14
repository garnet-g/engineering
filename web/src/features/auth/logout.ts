import "server-only";

/** How long signing out waits for the backend to revoke its session before clearing the cookie anyway. */
export const LOGOUT_TIMEOUT_MS = 2000;

/**
 * Run `revoke`, but give up waiting after LOGOUT_TIMEOUT_MS. Never throws: the backend session
 * expires on its own, so signing out must not depend on it.
 */
export async function revokeBestEffort(revoke: () => Promise<void>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, LOGOUT_TIMEOUT_MS);
  });
  try {
    const call = revoke();
    call.catch(() => {}); // a late failure after the timeout must not go unhandled
    await Promise.race([call, timeout]);
  } catch {
    // ignored: see above
  } finally {
    clearTimeout(timer);
  }
}
