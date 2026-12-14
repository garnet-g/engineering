import type { Metadata } from "next";
import { RegisterEmployerForm } from "@/features/auth/RegisterForms";
import { AuthFooter, AuthHeading, redirectSignedIn, TextLink } from "@/features/auth/page-helpers";
import { href } from "@/lib/routes";

export const metadata: Metadata = { title: "Create an employer account" };

/** A05 employer sign-up. The contact becomes the company's owner. */
export default async function RegisterEmployerPage() {
  await redirectSignedIn();
  return (
    <>
      <AuthHeading title="Create an employer account">
        You can set up your company and draft jobs straight away. Jobs go live once we have verified the company.
      </AuthHeading>
      <RegisterEmployerForm />
      <AuthFooter>
        Looking for work? <TextLink href={href("auth.register_engineer")}>Create an engineer account</TextLink>
        <br />
        Already have an account? <TextLink href={href("auth.login")}>Log in</TextLink>
      </AuthFooter>
    </>
  );
}
