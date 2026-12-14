import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { TwoFactorForm } from "@/features/auth/TwoFactorForm";
import { AuthFooter, AuthHeading, one, redirectSignedIn, TextLink, type SearchParams } from "@/features/auth/page-helpers";
import { getSession, readPending } from "@/lib/auth/session";
import { href } from "@/lib/routes";

export const metadata: Metadata = { title: "Two-factor sign-in" };

/**
 * A02 second factor. Only for a visitor whose password was just checked (a pending sign-in, 10
 * minutes); anyone else goes to /login (`expired=1` when the pending sign-in ran out).
 */
export default async function TwoFactorPage({ searchParams }: { searchParams: SearchParams }) {
  await redirectSignedIn();
  const pending = await readPending("2fa");
  if (!pending) {
    const stale = (await getSession()).pending === "2fa";
    redirect(stale ? href("auth.login", {}, { expired: "1" }) : href("auth.login"));
  }
  const recovery = one((await searchParams).recovery) === "1";
  return (
    <>
      <AuthHeading title={recovery ? "Use a recovery code" : "Enter your sign-in code"}>
        {recovery
          ? "Type one of the recovery codes you saved when you set up two-factor sign-in. Each code works once."
          : "Open your authenticator app and type the 6-digit code it shows for Engineers Co."}
      </AuthHeading>
      <TwoFactorForm key={recovery ? "recovery" : "totp"} mode={recovery ? "recovery" : "totp"} />
      <p className="mt-2 text-[15px]">
        {recovery ? (
          <TextLink href={href("auth.two_factor")}>Use your authenticator app instead</TextLink>
        ) : (
          <TextLink href={href("auth.two_factor", {}, { recovery: "1" })}>Use a recovery code instead</TextLink>
        )}
      </p>
      <AuthFooter>
        Not you? <TextLink href={href("auth.login")}>Start again</TextLink>
      </AuthFooter>
    </>
  );
}
