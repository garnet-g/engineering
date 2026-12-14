import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { safeNext } from "@/lib/auth/safe-next";
import { startPending } from "@/lib/auth/session";
import { href, roleDashboard } from "@/lib/routes";
import { isMockMode } from "@/services";
import { mockSocialSignup } from "@/services/dev";

const PROVIDERS = new Set(["google", "linkedin"]);
const TEXT = { "content-type": "text/plain; charset=utf-8" };

const notFound = () => new NextResponse("Not found", { status: 404, headers: TEXT });

async function provider(params: Promise<{ provider: string }>): Promise<"google" | "linkedin" | null> {
  if (!isMockMode()) return null;
  const { provider } = await params;
  return PROVIDERS.has(provider) ? (provider as "google" | "linkedin") : null;
}

/**
 * Social sign-in, mock only (404 with real services until the backend's OAuth contract exists).
 * A POST from the login page's form buttons (the middleware checks it is same-origin), so a link or
 * prefetch can never make an account. Stands in for the provider round trip: a new account without
 * a role is made and the visitor lands on A06 (/register/complete) in a pending step, not signed in,
 * holding the challenge completeSocialSignup needs. A signed-in visitor goes to their dashboard and
 * keeps their session.
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ provider: string }> }): Promise<NextResponse> {
  const p = await provider(params);
  if (!p) return notFound();
  const user = await getCurrentUser();
  if (user) return NextResponse.redirect(new URL(roleDashboard(user.role), req.url), 303);
  let next: FormDataEntryValue | null = null;
  try {
    next = (await req.formData()).get("next");
  } catch {
    // No form body: no next.
  }
  const { userId, challenge } = mockSocialSignup(p);
  await startPending("role", { userId, token: challenge, next: safeNext(typeof next === "string" ? next : null, "") });
  return NextResponse.redirect(new URL(href("auth.complete"), req.url), 303);
}

/** GET changes nothing: 405 (404 where POST would be). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ provider: string }> }): Promise<NextResponse> {
  if (!(await provider(params))) return notFound();
  return new NextResponse("Method not allowed", { status: 405, headers: { ...TEXT, allow: "POST" } });
}
