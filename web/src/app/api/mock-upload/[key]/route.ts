import { NextResponse } from "next/server";
import { MAX_UPLOAD_BYTES } from "@/contracts/uploads";
import { json, loginRequired } from "@/lib/api-response";
import { getCurrentUser } from "@/lib/auth/current-user";
import { getSession } from "@/lib/auth/session";
import { assertCsrf, assertSameOrigin, HttpError } from "@/lib/csrf";
import { isMockMode } from "@/lib/mode";
import { mockExpectedSize, mockRead, mockReceive } from "@/services/mock-upload";

type Ctx = { params: Promise<{ key: string }> };

const notFound = () => new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" } });

/** Read at most `cap` bytes of the body; `over` when there was more (reading stops there). */
async function readCapped(req: Request, cap: number): Promise<{ bytes: Uint8Array; over: boolean }> {
  const reader = req.body?.getReader();
  if (!reader) return { bytes: new Uint8Array(), over: false };
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > cap) {
      await reader.cancel();
      return { bytes: concat(chunks, total - value.length), over: true };
    }
    chunks.push(value);
  }
  return { bytes: concat(chunks, total), over: false };
}

function concat(chunks: Uint8Array[], length: number): Uint8Array {
  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/**
 * Mock storage only (404 with real services). PUT the bytes for a key from /api/uploads/sign: same
 * Origin, the signed-in user the key was issued to, the session's `x-csrf-token`. The key works once
 * and for 15 minutes; the body must be the signed size (10 MB at most) and start with the signed
 * type's magic bytes. Unknown and someone else's keys both answer 404.
 */
export async function PUT(req: Request, { params }: Ctx): Promise<NextResponse> {
  if (!isMockMode()) return notFound();
  try {
    assertSameOrigin(req);
    const user = await getCurrentUser();
    if (!user) return await loginRequired();
    assertCsrf(req, await getSession());
    const { key } = await params;
    const expected = mockExpectedSize(key, user.id);
    const declared = Number(req.headers.get("content-length") ?? "0");
    let bytes: Uint8Array = new Uint8Array();
    if (expected > 0 && !(declared > MAX_UPLOAD_BYTES)) {
      // One byte past the signed size is enough to know it is wrong; never read past 10 MB.
      ({ bytes } = await readCapped(req, Math.min(expected, MAX_UPLOAD_BYTES) + 1));
    } else if (declared > MAX_UPLOAD_BYTES) {
      bytes = new Uint8Array(MAX_UPLOAD_BYTES + 1); // spends the key: it was offered more than allowed
    }
    const result = mockReceive(key, user.id, bytes);
    if (!result) return notFound();
    if (!result.ok) return json({ error: result.error }, result.status);
    return json({ key: result.key });
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    throw e;
  }
}

/** RFC 6266 file name: a plain ASCII fallback plus the UTF-8 name. */
function disposition(kind: "attachment" | "inline", name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]|["\\;]/g, "_");
  return `${kind}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

/**
 * Mock storage only. GET a stored file through a signedUrl link: the signed-in viewer the link was
 * made for, before it expires; 404 otherwise. Served with the stored type (never one the request
 * names), nosniff, a sandboxing CSP, and as a download for PDFs.
 */
export async function GET(req: Request, { params }: Ctx): Promise<NextResponse> {
  if (!isMockMode()) return notFound();
  const user = await getCurrentUser();
  if (!user) return notFound();
  const { key } = await params;
  const url = new URL(req.url);
  const file = mockRead(key, user.id, url.searchParams.get("exp"), url.searchParams.get("sig"));
  if (!file) return notFound();
  return new NextResponse(Buffer.from(file.bytes), {
    status: 200,
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(file.size),
      "Content-Disposition": disposition(file.contentType === "application/pdf" ? "attachment" : "inline", file.name),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; img-src 'self'; sandbox",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
