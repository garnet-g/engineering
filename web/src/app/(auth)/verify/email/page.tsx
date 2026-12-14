import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ResendForm } from "@/features/auth/OtpForm";
import { AuthFooter, AuthHeading, TextLink } from "@/features/auth/page-helpers";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loginUrl } from "@/lib/auth/safe-next";
import { readPending } from "@/lib/auth/session";
import { href, roleDashboard } from "@/lib/routes";

export const metadata: Metadata = { title: "Check your email" };

/**
 * A07 pending page: "check your email", with a resend that waits 60 s between sends. For a
 * signed-in user whose address is not verified, and for the visitor who has just signed up (a
 * pending step: the same page whether or not that address already had an account). Verified users
 * move on; anyone else goes to login.
 */
export default async function VerifyEmailPage() {
  const user = await getCurrentUser();
  if (user?.emailVerified) redirect(user.phoneVerified ? roleDashboard(user.role) : href("auth.verify_phone"));
  if (!user && !(await readPending("verify_email"))) redirect(loginUrl(href("auth.verify_email_pending")));
  return (
    <>
      <AuthHeading title="Check your email">
        We sent a link to {user ? "your email address" : "the address you gave"}. Open it to confirm the address. The link works for 24 hours.
      </AuthHeading>
      <p className="mb-5 text-[15px]">Nothing yet? Check your spam folder, or send a new link.</p>
      <ResendForm channel="email" label="Send a new link" coolingOnLoad={!user} />
      <AuthFooter>
        {user ? (
          <>
            Wrong address? <TextLink href={href("site.contact", {}, { topic: "account" })}>Contact us</TextLink>
          </>
        ) : (
          <>
            Confirmed it already? <TextLink href={href("auth.login")}>Log in</TextLink>
          </>
        )}
      </AuthFooter>
    </>
  );
}
