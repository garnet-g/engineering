import type { Metadata } from "next";
import Link from "next/link";
import { Section, StaticPage } from "@/features/site/StaticPage";
import { href } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Help",
  description: "How applying, profiles, employer verification and reporting a listing work on Engineers Co.",
  alternates: { canonical: href("site.help") },
};

const LINK = "underline underline-offset-2";

export default function HelpPage() {
  return (
    <StaticPage title="Help" lead="Answers to the questions we hear most.">
      <Section id="applying" title="Applying for a job">
        <p>
          Sign in, verify your email address and fill in your profile to at least 60 percent. Then use{" "}
          <b className="font-semibold">Apply with your profile</b> on any job. If something is missing, the apply page tells you what and
          links to it.
        </p>
      </Section>
      <Section id="profile" title="Your profile and who sees it">
        <p>
          Your profile has seven steps: basics, experience, education, skills, certifications, portfolio and preferences. Add your
          professional registration in certifications. You choose who can see the profile, and your contact details stay hidden unless
          you show them. See <Link href={href("site.privacy")} className={LINK}>privacy</Link>.
        </p>
      </Section>
      <Section id="verification" title="Employer verification">
        <p>Employers can register and draft jobs straight away. To publish, we check the company first. You need:</p>
        <ul>
          <li>Company details: name, industry, size and website.</li>
          <li>A registration document for the company.</li>
          <li>A work email address on the company&apos;s domain.</li>
          <li>Your team members, if others will hire with you.</li>
        </ul>
        <p>Verified companies show a verified badge on their jobs and company page.</p>
      </Section>
      <Section id="report" title="Reporting a listing">
        <p>
          Never pay to apply. If a job asks for money or looks wrong, use <b className="font-semibold">Report this listing</b> on the job
          page, or <Link href={href("site.contact", {}, { topic: "report" })} className={LINK}>contact us</Link>.
        </p>
      </Section>
      <Section id="plans" title="Plans and payment">
        <p>
          Engineers use Engineers Co for free. Employers and engineers who want more can see the{" "}
          <Link href={href("billing.pricing")} className={LINK}>plans</Link>. Payment by M-Pesa or Visa is handled by our payments
          provider.
        </p>
      </Section>
    </StaticPage>
  );
}
