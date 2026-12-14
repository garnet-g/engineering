import type { Metadata } from "next";
import { RegisterEngineerForm } from "@/features/auth/RegisterForms";
import { AuthFooter, AuthHeading, redirectSignedIn, TextLink } from "@/features/auth/page-helpers";
import { href } from "@/lib/routes";

export const metadata: Metadata = { title: "Create an engineer account" };

/** A04 engineer sign-up. */
export default async function RegisterEngineerPage() {
  await redirectSignedIn();
  return (
    <>
      <AuthHeading title="Create an engineer account">Free. We send a link to confirm your email address.</AuthHeading>
      <RegisterEngineerForm />
      <AuthFooter>
        Hiring instead? <TextLink href={href("auth.register_employer")}>Create an employer account</TextLink>
        <br />
        Already have an account? <TextLink href={href("auth.login")}>Log in</TextLink>
      </AuthFooter>
    </>
  );
}
