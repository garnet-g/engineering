import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Toast } from "@/components/ui/Toast";
import { LoginForm } from "@/features/auth/LoginForm";
import { AuthFooter, AuthHeading, one, TextLink, type SearchParams } from "@/features/auth/page-helpers";
import { getCurrentUser } from "@/lib/auth/current-user";
import { safeNext } from "@/lib/auth/safe-next";
import { href, roleDashboard } from "@/lib/routes";
import { isMockMode } from "@/services";

export const metadata: Metadata = { title: "Log in" };

const SOCIAL = [
  ["google", "Continue with Google"],
  ["linkedin", "Continue with LinkedIn"],
] as const;

/**
 * A01 log in. `next` (through safeNext) rides in a hidden field. `reset=1` and `expired=1` explain
 * why the visitor is here. Social sign-in is offered where it works (mock services only for now).
 * A signed-in visitor goes on (the middleware does this first; this is the second gate).
 */
export default async function LoginPage({ searchParams }: { searchParams: SearchParams }) {
  const q = await searchParams;
  const next = safeNext(one(q.next), "");
  const user = await getCurrentUser();
  if (user) redirect(safeNext(next, roleDashboard(user.role)));
  const social = isMockMode();
  return (
    <>
      <AuthHeading title="Log in">Use the email address or phone number on your account.</AuthHeading>
      {one(q.reset) === "1" && (
        <div className="mb-5">
          <Toast tone="success" dismissible={false}>
            Your password has been changed. Log in with your new password.
          </Toast>
        </div>
      )}
      {one(q.expired) === "1" && (
        <div className="mb-5">
          <Toast tone="info" dismissible={false}>
            That sign-in timed out or had too many wrong codes. Please log in again.
          </Toast>
        </div>
      )}
      <LoginForm next={next} />
      <p className="mt-2 text-[15px]">
        <TextLink href={href("auth.forgot")}>Forgot your password?</TextLink>
      </p>
      {social && (
        <div className="mt-4 grid gap-3">
          <p className="flex items-center gap-3 text-sm text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or</p>
          {SOCIAL.map(([provider, label]) => (
            <form key={provider} method="post" action={href("auth.oauth", { provider })}>
              <input type="hidden" name="next" value={next} />
              <button
                type="submit"
                className="inline-flex min-h-12 w-full items-center justify-center rounded-btn border border-line bg-white px-5 font-semibold hover:border-ink"
              >
                {label}
              </button>
            </form>
          ))}
        </div>
      )}
      <p className="mt-5 rounded-2xl bg-sand px-4 py-3 text-sm">
        Admin accounts always need two-factor sign-in: after your password we ask for the code from your authenticator app.
      </p>
      <AuthFooter>
        New to Engineers Co? <TextLink href={href("auth.register")}>Create an account</TextLink>
      </AuthFooter>
    </>
  );
}
