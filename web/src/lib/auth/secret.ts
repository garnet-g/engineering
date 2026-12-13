// No "server-only": instrumentation.ts checks the secret at start-up, outside the React server layer.
import { isMockMode } from "@/lib/mode";

const MIN_SECRET = 32;

type G = typeof globalThis & { __ecSessionSecret?: string };

/**
 * The session sealing password: `SESSION_SECRET` (at least 32 characters). Required unless mock
 * services are in use, where a random per-process secret is generated (kept on globalThis so
 * middleware and render share it). Missing or short outside mock mode: throws.
 */
export function sessionPassword(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret) {
    if (secret.length < MIN_SECRET) throw new Error(`SESSION_SECRET must be at least ${MIN_SECRET} characters`);
    return secret;
  }
  if (!isMockMode()) throw new Error("SESSION_SECRET is required (at least 32 characters); set MOCK=1 for mock data");
  const g = globalThis as G;
  // Web Crypto, not node:crypto: instrumentation is also compiled for the edge runtime.
  g.__ecSessionSecret ??= Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, "0")).join("");
  return g.__ecSessionSecret;
}
