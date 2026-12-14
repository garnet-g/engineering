import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OtpForm, ResendForm } from "@/features/auth/OtpForm";
import { accountSettings, AuthFooter, AuthHeading, TextLink } from "@/features/auth/page-helpers";
import { requireUser } from "@/lib/auth/guards";
import { href, roleDashboard } from "@/lib/routes";

export const metadata: Metadata = { title: "Verify your phone" };

/** A08 phone code for the signed-in user: send, then type the 6 digits. Resend waits 60 s. */
export default async function VerifyPhonePage() {
  const user = await requireUser(href("auth.verify_phone"));
  if (user.phoneVerified) redirect(user.emailVerified ? roleDashboard(user.role) : href("auth.verify_email_pending"));
  const settings = accountSettings(user);
  return (
    <>
      <AuthHeading title="Verify your phone number">We text a 6-digit code to the number on your account. The code works for 10 minutes.</AuthHeading>
      <div className="grid gap-6">
        <ResendForm channel="phone" label="Text me a code" />
        <OtpForm />
      </div>
      {settings && (
        <AuthFooter>
          Wrong number? <TextLink href={settings}>Change your number</TextLink>
        </AuthFooter>
      )}
    </>
  );
}
