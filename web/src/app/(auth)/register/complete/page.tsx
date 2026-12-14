import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CompleteForm } from "@/features/auth/RegisterForms";
import { AuthHeading, redirectSignedIn } from "@/features/auth/page-helpers";
import { readPending } from "@/lib/auth/session";
import { href } from "@/lib/routes";

export const metadata: Metadata = { title: "Finish creating your account" };

/** A06 after a social sign-in made a new account: choose a role and accept the terms. */
export default async function RegisterCompletePage() {
  await redirectSignedIn();
  if (!(await readPending("role"))) redirect(href("auth.register"));
  return (
    <>
      <AuthHeading title="Finish creating your account">Tell us how you will use Engineers Co. You cannot change this later.</AuthHeading>
      <CompleteForm />
    </>
  );
}
