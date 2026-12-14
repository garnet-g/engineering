import type { NextResponse } from "next/server";
import { z } from "zod";
import { isUploadKind, MAX_FILENAME, type UploadKind } from "@/contracts/uploads";
import { json, loginRequired } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { userActionLimit } from "@/lib/auth/guards";
import { getSession } from "@/lib/auth/session";
import { assertCsrf, assertSameOrigin, HttpError } from "@/lib/csrf";
import { getServices } from "@/services";

/** Largest request body read (the JSON is four short fields). */
const MAX_BODY = 2048;

const SignBody = z.object({
  kind: z.custom<UploadKind>(isUploadKind),
  filename: z.string().min(1).max(MAX_FILENAME),
  size: z.number().int(),
  contentType: z.string().max(100),
});

const refuse = (error: string, status = 422) => json({ error }, status);

/**
 * POST /api/uploads/sign `{ kind, filename, size, contentType }` -> `{ url, fields, key }`.
 * In order: same Origin (403), a signed-in user (401 `{ login }`, so the page goes to the login
 * page instead of failing silently), the session's `x-csrf-token` (403), the per-user limit (429),
 * then the body and UploadService.sign (422 `{ error }`, no key). The key is random; the file name
 * is only kept, sanitised, as a display name.
 */
export async function POST(req: Request): Promise<NextResponse> {
  try {
    assertSameOrigin(req);
    const user = await getCurrentUser();
    if (!user) return await loginRequired();
    assertCsrf(req, await getSession());

    const limit = userActionLimit("uploadSign", user.id);
    if (!limit.allowed) return json({ error: "Too many uploads. Try again in a few minutes." }, 429, { "Retry-After": String(limit.retryAfter) });

    const text = await req.text();
    if (text.length > MAX_BODY) return refuse("This upload request is not valid.");
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      return refuse("This upload request is not valid.");
    }
    const body = SignBody.safeParse(raw);
    if (!body.success) return refuse("This file cannot be uploaded. Choose a PDF, PNG, JPG or WebP file up to 10 MB.");
    const signed = await (await getServices()).uploads.sign(user.id, body.data);
    if ("error" in signed) return refuse(signed.error);
    return json(signed);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    throw e;
  }
}

