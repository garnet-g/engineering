import type { Metadata } from "next";
import Link from "next/link";
import { Section, StaticPage } from "@/features/site/StaticPage";
import { href } from "@/lib/routes";

export const metadata: Metadata = {
  title: "About",
  description: "Engineers Co is a job site for engineers in Kenya and across Africa, with employers we have checked.",
  alternates: { canonical: href("site.about") },
};

export default function AboutPage() {
  return (
    <StaticPage title="About Engineers Co" lead="A job site for engineers in Kenya and across Africa, built to be quick on a phone and careful with your details.">
      <Section title="What we do">
        <p>
          We list engineering jobs in civil, electrical, mechanical and software engineering. Engineers apply with one profile; employers
          review applicants, message them and arrange interviews in one place.
        </p>
      </Section>
      <Section title="Employers we have checked">
        <p>
          Before an employer can publish a job, we check the company: its details, a registration document and a work email address.
          Checked employers show a verified badge. Never pay anyone to apply for a job on Engineers Co.
        </p>
      </Section>
      <Section title="Your details stay yours">
        <p>
          You choose who can see your profile, and your email, phone number and expected salary are hidden unless you choose to show
          them. Read our <Link href={href("site.privacy")} className="underline underline-offset-2">privacy notice</Link> to see how we
          use your data.
        </p>
      </Section>
      <Section title="Get in touch">
        <p>
          Questions, ideas or a listing that looks wrong: <Link href={href("site.contact")} className="underline underline-offset-2">contact us</Link>.
        </p>
      </Section>
    </StaticPage>
  );
}
