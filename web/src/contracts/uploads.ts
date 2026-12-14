import type { Role } from "./auth";

/* Uploads (base spec 5.5). The page asks the BFF to sign an upload, sends the file straight to
   storage, then submits its form with the returned key in a hidden field. Framework-free: the
   upload field (client) and the sign route (server) share these checks. */

export type UploadKind = "cv" | "certificate" | "logo" | "avatar" | "portfolio" | "attachment" | "company_doc";

export const UPLOAD_KINDS: readonly UploadKind[] = ["cv", "certificate", "logo", "avatar", "portfolio", "attachment", "company_doc"];

/** The only file types anyone may upload. Never SVG, HTML or anything that can run script. */
export type UploadType = "pdf" | "png" | "jpeg" | "webp";

export const UPLOAD_TYPES: Readonly<Record<UploadType, { mime: string; extensions: readonly string[]; label: string }>> = {
  pdf: { mime: "application/pdf", extensions: ["pdf"], label: "PDF" },
  png: { mime: "image/png", extensions: ["png"], label: "PNG" },
  jpeg: { mime: "image/jpeg", extensions: ["jpg", "jpeg"], label: "JPG" },
  webp: { mime: "image/webp", extensions: ["webp"], label: "WebP" },
};

/** Which types each kind takes (all within UPLOAD_TYPES). */
export const KIND_TYPES: Readonly<Record<UploadKind, readonly UploadType[]>> = {
  cv: ["pdf"],
  certificate: ["pdf", "png", "jpeg", "webp"],
  logo: ["png", "jpeg", "webp"],
  avatar: ["png", "jpeg", "webp"],
  portfolio: ["pdf", "png", "jpeg", "webp"],
  attachment: ["pdf", "png", "jpeg", "webp"],
  company_doc: ["pdf", "png", "jpeg", "webp"],
};

/** Which roles may upload each kind. */
export const KIND_ROLES: Readonly<Record<UploadKind, readonly Role[]>> = {
  cv: ["engineer"],
  certificate: ["engineer"],
  avatar: ["engineer", "employer"],
  portfolio: ["engineer"],
  attachment: ["engineer", "employer"],
  logo: ["employer"],
  company_doc: ["employer"],
};

/** 10 MB, for every kind. */
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const MAX_FILENAME = 255;
/** Longest display name kept for a file. */
export const MAX_DISPLAY_NAME = 120;

export type SignRequest = { kind: UploadKind; filename: string; size: number; contentType: string };

/**
 * Where to send the file: PUT the bytes to `url` with `fields` as request headers. `key` names the
 * upload in forms (a random id; it never contains the file name).
 */
export type SignedUpload = { url: string; fields: Record<string, string>; key: string };

/** A finished upload, as its owner may see it. `name` is the sanitised display name. */
export type UploadInfo = { key: string; kind: UploadKind; name: string; contentType: string; size: number };

/** A stored file a form refers to: its key and display name. */
export type UploadRef = { key: string; name: string };

export function isUploadKind(v: unknown): v is UploadKind {
  return typeof v === "string" && (UPLOAD_KINDS as readonly string[]).includes(v);
}

/** The `accept` attribute for a kind's file input. */
export function acceptFor(kind: UploadKind): string {
  return KIND_TYPES[kind].flatMap((t) => [UPLOAD_TYPES[t].mime, ...UPLOAD_TYPES[t].extensions.map((e) => `.${e}`)]).join(",");
}

/** "PDF", "PDF, PNG, JPG or WebP": the types a kind takes, for hints and errors. */
export function typesText(kind: UploadKind): string {
  const labels = KIND_TYPES[kind].map((t) => UPLOAD_TYPES[t].label);
  return labels.length === 1 ? labels[0]! : `${labels.slice(0, -1).join(", ")} or ${labels.at(-1)}`;
}

function extensionOf(filename: string): string {
  const base = filename.split(/[\\/]/).pop() ?? "";
  const dot = base.lastIndexOf(".");
  return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
}

/**
 * Check a requested upload: kind, extension, declared content type (which must agree with the
 * extension) and size. Returns the file's type, or a plain-language error. The browser runs it
 * before signing; the server runs it again, and the storage side checks the bytes.
 */
export function checkUpload(req: { kind: unknown; filename: unknown; size: unknown; contentType: unknown }): { type: UploadType } | { error: string } {
  if (!isUploadKind(req.kind)) return { error: "This kind of upload is not allowed." };
  const kind = req.kind;
  const allowed = `Choose a ${typesText(kind)} file.`;
  if (typeof req.filename !== "string" || !req.filename.trim() || req.filename.length > MAX_FILENAME) return { error: allowed };
  const ext = extensionOf(req.filename);
  const type = KIND_TYPES[kind].find((t) => UPLOAD_TYPES[t].extensions.includes(ext));
  if (!type) return { error: allowed };
  const declared = typeof req.contentType === "string" ? req.contentType.split(";")[0]!.trim().toLowerCase() : "";
  if (declared !== UPLOAD_TYPES[type].mime) return { error: allowed };
  if (typeof req.size !== "number" || !Number.isInteger(req.size) || req.size <= 0) return { error: "This file is empty." };
  if (req.size > MAX_UPLOAD_BYTES) return { error: "This file is larger than 10 MB." };
  return { type };
}

/**
 * A file name safe to show and to put in a Content-Disposition header: no folders, no control or
 * quote characters, at most MAX_DISPLAY_NAME characters with the extension kept. Never used in keys or paths.
 */
export function displayName(filename: string): string {
  const base = (filename.split(/[\\/]/).pop() ?? "")
    .normalize("NFC")
    .replace(/[\u0000-\u001f\u007f-\u009f"<>`\\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!base || base.startsWith(".")) return `file${base}`.slice(0, MAX_DISPLAY_NAME) || "file";
  if (base.length <= MAX_DISPLAY_NAME) return base;
  const ext = extensionOf(base);
  const keep = MAX_DISPLAY_NAME - (ext ? ext.length + 1 : 0);
  return ext ? `${base.slice(0, keep)}.${ext}` : base.slice(0, MAX_DISPLAY_NAME);
}

/** Upload keys are opaque: "up_" and 32 URL-safe characters. */
export const UPLOAD_KEY_PATTERN = /^up_[A-Za-z0-9_-]{32}$/;

export function isUploadKey(v: unknown): v is string {
  return typeof v === "string" && UPLOAD_KEY_PATTERN.test(v);
}
