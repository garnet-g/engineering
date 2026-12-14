import "server-only";
import { isMockMode } from "@/lib/mode";
import { expectedSize, readUpload, receiveUpload, type ReceiveResult, type StoredFile } from "@/mock/services/uploads";

/**
 * The mock upload route's way into the mock storage (route handlers may not import src/mock). Every
 * function refuses unless mock services are in use: none of this exists otherwise.
 */

export type { ReceiveResult, StoredFile };

export function mockReceive(key: string, userId: string, bytes: Uint8Array): ReceiveResult | null {
  return isMockMode() ? receiveUpload(key, userId, bytes) : null;
}

/** The size the signed upload `key` expects from `userId`, or 0 when it will be refused. */
export function mockExpectedSize(key: string, userId: string): number {
  return isMockMode() ? expectedSize(key, userId) : 0;
}

export function mockRead(key: string, viewerId: string, exp: string | null, sig: string | null): StoredFile | null {
  return isMockMode() ? readUpload(key, viewerId, exp, sig) : null;
}
