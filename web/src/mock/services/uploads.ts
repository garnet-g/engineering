import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { UploadService } from "@/contracts/services";
import {
  checkUpload,
  displayName,
  isUploadKey,
  KIND_ROLES,
  UPLOAD_TYPES,
  type SignRequest,
  type SignedUpload,
  type UploadInfo,
  type UploadKind,
  type UploadType,
} from "@/contracts/uploads";
import { sessionPassword } from "@/lib/auth/secret";
import { DEMO_CV_KEY, DEMO_CV_NAME } from "../fixtures/profiles";
import type { MockContext } from "../index";
import { getStore, registerSeed, type Store } from "../store";
import { usersInStore } from "./auth";

/* The mock host's stand-in for object storage. `sign` issues a one-time key; the browser PUTs the
   bytes to /api/mock-upload/<key> (mock mode only), which calls receiveUpload; documents are read
   back through signedUrl links, checked by readUpload. Times are real time (not the mock clock), so
   expiry works under MOCK_NOW. */

/** A signed upload waiting for its bytes. */
type Pending = { userId: string; kind: UploadKind; type: UploadType; name: string; size: number; expiresAt: number; used: boolean };

/** A stored file. `contentType` is the canonical type of the checked bytes, never what a client sent. */
export type StoredFile = { ownerId: string; kind: UploadKind; contentType: string; name: string; size: number; bytes: Uint8Array; uploadedAt: number };

/** How long a signed upload may wait for its bytes. */
export const SIGN_TTL_MS = 15 * 60_000;
/** How long a signedUrl link works. */
export const LINK_TTL_MS = 10 * 60_000;
/** Mock storage caps, so a long dev session cannot eat the machine's memory. */
const MAX_FILES_PER_USER = 50;
const MAX_TOTAL_BYTES = 200 * 1024 * 1024;

/** The demo engineer's CV bytes, so "use my profile CV" works from a fresh store. */
const DEMO_CV = new TextEncoder().encode(
  "%PDF-1.4\n1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj\n2 0 obj <</Type /Pages /Kids [] /Count 0>> endobj\ntrailer <</Root 1 0 R>>\n%%EOF\n",
);

registerSeed("uploads", (s) => {
  s.data["uploads.pending"] = new Map<string, Pending>();
  s.data["uploads.files"] = new Map<string, StoredFile>([
    [
      DEMO_CV_KEY,
      { ownerId: "u-eng-wanjiru", kind: "cv", contentType: "application/pdf", name: DEMO_CV_NAME, size: DEMO_CV.length, bytes: DEMO_CV, uploadedAt: 0 },
    ],
  ]);
});

function pendingIn(s: Store): Map<string, Pending> {
  return s.data["uploads.pending"] as Map<string, Pending>;
}

/** The stored files by key (shared, mutable). For mock services and tests only. */
export function filesInStore(s: Store): Map<string, StoredFile> {
  return s.data["uploads.files"] as Map<string, StoredFile>;
}

/** Does the file start with the signature of its type? */
export function magicMatches(type: UploadType, b: Uint8Array): boolean {
  const starts = (sig: number[], at = 0) => b.length >= at + sig.length && sig.every((x, i) => b[at + i] === x);
  switch (type) {
    case "pdf":
      return starts([0x25, 0x50, 0x44, 0x46, 0x2d]); // %PDF-
    case "png":
      return starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpeg":
      return starts([0xff, 0xd8, 0xff]);
    case "webp":
      return starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8); // RIFF....WEBP
  }
}

function typeOfMime(mime: string): UploadType | null {
  return (Object.keys(UPLOAD_TYPES) as UploadType[]).find((t) => UPLOAD_TYPES[t].mime === mime) ?? null;
}

function signature(key: string, viewerId: string, exp: number): string {
  return createHmac("sha256", sessionPassword()).update(`mock-upload|${key}|${viewerId}|${exp}`).digest("base64url");
}

function sameText(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export type ReceiveResult = { ok: true; key: string } | { ok: false; status: 404 | 409 | 410 | 413 | 422 | 507; error: string };

/**
 * Take the bytes for signed upload `key` from `userId`. The key must have been issued to this user,
 * be unexpired and unused; a key is spent by its first attempt, whatever the outcome. The bytes
 * must be exactly the signed size (at most 10 MB) and start with the signature of the signed type.
 * Someone else's key and an unknown key look the same (404).
 */
export function receiveUpload(key: string, userId: string, bytes: Uint8Array, nowMs = Date.now()): ReceiveResult {
  const s = getStore();
  const pending = isUploadKey(key) ? pendingIn(s).get(key) : undefined;
  if (!pending || pending.userId !== userId) return { ok: false, status: 404, error: "This upload link is not valid." };
  if (pending.used) return { ok: false, status: 409, error: "This upload link has already been used." };
  pending.used = true;
  if (nowMs > pending.expiresAt) return { ok: false, status: 410, error: "This upload link has expired. Choose the file again." };
  if (bytes.length !== pending.size) return { ok: false, status: 413, error: "The file is not the size that was declared." };
  if (!magicMatches(pending.type, bytes)) return { ok: false, status: 422, error: `This file is not a real ${UPLOAD_TYPES[pending.type].label} file.` };
  const files = filesInStore(s);
  const total = [...files.values()].reduce((n, f) => n + f.size, 0);
  const mine = [...files.values()].filter((f) => f.ownerId === userId).length;
  if (total + bytes.length > MAX_TOTAL_BYTES || mine >= MAX_FILES_PER_USER) return { ok: false, status: 507, error: "Storage is full. Reset the mock data." };
  files.set(key, { ownerId: userId, kind: pending.kind, contentType: UPLOAD_TYPES[pending.type].mime, name: pending.name, size: bytes.length, bytes: bytes.slice(), uploadedAt: nowMs });
  pendingIn(s).delete(key);
  return { ok: true, key };
}

/** The most bytes receiveUpload could accept for `key` (0 when it will refuse): lets the route stop reading early. */
export function expectedSize(key: string, userId: string): number {
  const p = isUploadKey(key) ? pendingIn(getStore()).get(key) : undefined;
  return p && p.userId === userId && !p.used ? p.size : 0;
}

/**
 * The file behind a signedUrl link, for the signed-in `viewerId`: the signature must be valid for
 * this key and viewer and unexpired. Null otherwise (the route answers 404).
 */
export function readUpload(key: string, viewerId: string, exp: string | null, sig: string | null, nowMs = Date.now()): StoredFile | null {
  if (!isUploadKey(key) || !exp || !sig || !/^\d{1,15}$/.test(exp)) return null;
  const expMs = Number(exp);
  if (nowMs > expMs || !sameText(sig, signature(key, viewerId, expMs))) return null;
  const file = filesInStore(getStore()).get(key);
  return file && file.ownerId === viewerId ? file : null;
}

export class MockUploadService implements UploadService {
  constructor(protected readonly ctx: MockContext) {}

  async sign(userId: string, req: SignRequest): Promise<SignedUpload | { error: string }> {
    const checked = checkUpload(req);
    if ("error" in checked) return checked;
    const user = usersInStore(getStore()).get(userId);
    if (!user || !KIND_ROLES[req.kind].includes(user.role)) return { error: "You cannot upload this kind of file." };
    const key = `up_${randomBytes(24).toString("base64url")}`;
    pendingIn(getStore()).set(key, {
      userId,
      kind: req.kind,
      type: checked.type,
      name: displayName(req.filename),
      size: req.size,
      expiresAt: Date.now() + SIGN_TTL_MS,
      used: false,
    });
    return { url: `/api/mock-upload/${key}`, fields: { "content-type": UPLOAD_TYPES[checked.type].mime }, key };
  }

  async get(key: string, userId: string): Promise<UploadInfo | null> {
    const f = isUploadKey(key) ? filesInStore(getStore()).get(key) : undefined;
    if (!f || f.ownerId !== userId) return null;
    return { key, kind: f.kind, name: f.name, contentType: f.contentType, size: f.size };
  }

  async signedUrl(key: string, viewerId: string): Promise<string | null> {
    const f = isUploadKey(key) ? filesInStore(getStore()).get(key) : undefined;
    // Only the uploader for now; employers reading an application are added with the pipeline.
    if (!f || f.ownerId !== viewerId || !typeOfMime(f.contentType)) return null;
    const exp = Date.now() + LINK_TTL_MS;
    return `/api/mock-upload/${key}?exp=${exp}&sig=${signature(key, viewerId, exp)}`;
  }
}
