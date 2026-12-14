import type { Metadata } from "next";
import Link from "next/link";
import { Section, StaticPage } from "@/features/site/StaticPage";
import { href } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The rules for using Engineers Co as an engineer or an employer.",
  alternates: { canonical: href("site.terms") },
};

export default function TermsPage() {
  return (
    <StaticPage title="Terms of use" lead="The rules for using Engineers Co, in plain language.">
      <Section title="Your account">
        <ul>
          <li>Give true details about yourself or your company, and keep them up to date.</li>
          <li>Keep your password to yourself. You are responsible for what is done with your account.</li>
          <li>Each account has one role: engineer or employer.</li>
        </ul>
      </Section>
      <Section title="For engineers">
        <ul>
          <li>Applying, saving jobs and job alerts are free.</li>
          <li>Only apply with qualifications and registrations you really hold.</li>
          <li>Never pay an employer or anyone else to apply or to be interviewed. Report it to us if asked.</li>
        </ul>
      </Section>
      <Section title="For employers">
        <ul>
          <li>Post real jobs that you are hiring for, with honest pay and conditions.</li>
          <li>Jobs are published only once we have verified your company, and we may review or remove listings.</li>
          <li>Use candidates&apos; details only to recruit for your jobs.</li>
          <li>Paid plans are billed by our payments provider; their terms cover payment.</li>
        </ul>
      </Section>
      <Section title="What we may do">
        <p>
          We may remove content or suspend accounts that break these rules or put others at risk. If something looks wrong,{" "}
          <Link href={href("site.contact")} className="underline underline-offset-2">tell us</Link>.
        </p>
      </Section>
    </StaticPage>
  );
}
