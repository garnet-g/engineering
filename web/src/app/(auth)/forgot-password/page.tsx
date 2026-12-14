import type { Metadata } from "next";
import { ForgotForm } from "@/features/auth/PasswordResetForms";
import { AuthFooter, AuthHeading, TextLink } from "@/features/auth/page-helpers";
import { href } from "@/lib/routes";

export const metadata: Metadata = { title: "Reset your password" };

/** A09 forgot password: the answer is the same whether or not an account matches. */
export default async function ForgotPasswordPage() {
  return (
    <>
      <AuthHeading title="Reset your password">Enter the email address or phone number on your account. We will email you a link to set a new password.</AuthHeading>
      <ForgotForm />
      <AuthFooter>
        Remembered it? <TextLink href={href("auth.login")}>Log in</TextLink>
      </AuthFooter>
    </>
  );
}
