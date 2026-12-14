import type { Metadata } from "next";
import { ResetForm } from "@/features/auth/PasswordResetForms";
import { AuthFooter, AuthHeading, TextLink } from "@/features/auth/page-helpers";
import { isTokenShaped } from "@/features/auth/schemas";
import { href } from "@/lib/routes";

// The token is in this page's URL: never send it to another site in a Referer.
export const metadata: Metadata = { title: "Set a new password", referrer: "no-referrer" };

/**
 * A10 set a new password. The token goes into a hidden field and nowhere else on the page. A
 * malformed token shows the invalid-link state at once; an expired or used one is found out on
 * submit (the same neutral message).
 */
export default async function ResetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const forgot = <TextLink href={href("auth.forgot")}>Ask for a new link</TextLink>;
  if (!isTokenShaped(token)) {
    return (
      <div data-state="invalid">
        <AuthHeading title="This reset link does not work">It may have expired, been used already, or been copied only in part.</AuthHeading>
        {forgot}
      </div>
    );
  }
  return (
    <div data-state="form">
      <AuthHeading title="Set a new password">Choose a password you do not use anywhere else. You will be signed out everywhere.</AuthHeading>
      <ResetForm token={token} />
      <AuthFooter>Link not working? {forgot}</AuthFooter>
    </div>
  );
}
