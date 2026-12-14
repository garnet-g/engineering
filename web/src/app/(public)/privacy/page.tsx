import type { Metadata } from "next";
import Link from "next/link";
import { Section, StaticPage } from "@/features/site/StaticPage";
import { href } from "@/lib/routes";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Engineers Co keeps about you, who can see it, and how to get or delete it.",
  alternates: { canonical: href("site.privacy") },
};

export default function PrivacyPage() {
  return (
    <StaticPage title="Privacy" lead="What we keep about you, who can see it, and how to get a copy or delete it.">
      <Section title="What we keep">
        <p>
          Your account details, your profile, the jobs you save and apply to, your messages, and the documents you upload, such as your
          CV and certificates.
        </p>
      </Section>
      <Section title="Who can see your profile">
        <ul>
          <li>You choose: anyone, verified employers only, or only you.</li>
          <li>Your email, phone number, expected salary and current employer are hidden unless you turn them on in your privacy settings.</li>
          <li>An employer you apply to sees the profile and documents you send with that application.</li>
          <li>Documents are shared through short-lived links, never public addresses.</li>
        </ul>
      </Section>
      <Section title="Your rights">
        <p>
          We handle your data under Kenya&apos;s Data Protection Act, 2019. From your settings you can download your data (we email you a
          link that works for 7 days) or delete your account. Deleting starts a 14-day grace period; logging in during that time cancels
          it.
        </p>
      </Section>
      <Section title="Questions">
        <p>
          <Link href={href("site.contact")} className="underline underline-offset-2">Contact us</Link> about anything on this page.
        </p>
      </Section>
    </StaticPage>
  );
}
