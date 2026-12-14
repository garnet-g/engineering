import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import type { VerifyEmailResult } from "@/contracts/auth";
import { ResendForm } from "@/features/auth/OtpForm";
import { AuthHeading } from "@/features/auth/page-helpers";
import { isTokenShaped } from "@/features/auth/schemas";
import { getCurrentUser } from "@/lib/auth/current-user";
import { loginUrl } from "@/lib/auth/safe-next";
import { href, roleDashboard } from "@/lib/routes";
import { getServices } from "@/services";

// The token is in this page's URL: never send it to another site in a Referer.
export const metadata: Metadata = { title: "Verify your email", referrer: "no-referrer" };

const COPY: Record<VerifyEmailResult, { title: string; text: string }> = {
  ok: { title: "Email address verified", text: "Thank you. Your email address is confirmed." },
  expired: { title: "This link has expired", text: "Links work for 24 hours. Ask for a new one and use it soon." },
  invalid: { title: "This link does not work", text: "It may have been copied only in part, or replaced by a newer link. Ask for a new one." },
};

/**
 * A07 the emailed link. Verifying is safe to repeat (mail scanners open links first), so the link
 * does its work on GET. The token is shown nowhere on the page. States: ok, expired, invalid.
 */
export default async function VerifyEmailTokenPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const result: VerifyEmailResult = isTokenShaped(token) ? await (await getServices()).auth.verifyEmail(token) : "invalid";
  const user = await getCurrentUser();
  let action: ReactNode;
  if (result === "ok") {
    if (!user) action = <Button href={loginUrl(href("auth.verify_phone"))}>Log in to continue</Button>;
    else if (!user.phoneVerified) action = <Button href={href("auth.verify_phone")}>Verify your phone</Button>;
    else action = <Button href={roleDashboard(user.role)}>Continue</Button>;
  } else {
    action = user ? (
      <ResendForm channel="email" label="Send a new link" />
    ) : (
      <Button href={loginUrl(href("auth.verify_email_pending"))}>Log in to get a new link</Button>
    );
  }
  return (
    <div data-state={result}>
      <AuthHeading title={COPY[result].title}>{COPY[result].text}</AuthHeading>
      {action}
    </div>
  );
}
