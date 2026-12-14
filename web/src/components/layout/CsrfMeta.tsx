import "server-only";
import { getSession } from "@/lib/auth/session";

/** The session's token for `x-csrf-token` (non-action POST routes such as upload signing), or null. */
export async function csrfToken(): Promise<string | null> {
  return (await getSession()).csrf ?? null;
}

/**
 * `<meta name="csrf-token">` for client fetches (UploadField reads it). React places it in the
 * document head. Nothing without a token.
 */
export function CsrfMeta({ token }: { token: string | null }) {
  return token ? <meta name="csrf-token" content={token} /> : null;
}
