import { NextResponse, type NextRequest } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";
import { safeNext } from "@/lib/auth/safe-next";
import { startPending } from "@/lib/auth/session";
import { href, roleDashboard } from "@/lib/routes";
import { isMockMode } from "@/services";
import { mockSocialSignup } from "@/services/dev";

const PROVIDERS = new Set(["google", "linkedin"]);

const notFound = () => new NextResponse("Not found", { status: 404, headers: { "content-type": "text/plain; charset=utf-8" } });

/**
 * Social sign-in, mock only (404 with real services until the backend's OAuth contract exists).
 * Stands in for the provider round trip: a new account without a role is made and the visitor
 * lands on A06 (/register/complete) in a pending step, not signed in. A signed-in visitor goes to
 * their dashboard and keeps their session.
 */
export async function GET(req: NextRequest, { params }: { params: Promise<{ provider: string }> }): Promise<NextResponse> {
  if (!isMockMode()) return notFound();
  const { provider } = await params;
  if (!PROVIDERS.has(provider)) return notFound();
  const user = await getCurrentUser();
  if (user) return NextResponse.redirect(new URL(roleDashboard(user.role), req.url), 303);
  const userId = mockSocialSignup(provider as "google" | "linkedin");
  await startPending("role", { userId, next: safeNext(req.nextUrl.searchParams.get("next"), "") });
  return NextResponse.redirect(new URL(href("auth.complete"), req.url), 303);
}
