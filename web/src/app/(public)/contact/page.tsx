import type { Metadata } from "next";
import { ContactForm } from "@/features/site/ContactForm";
import { isJobSlug, topicFrom } from "@/features/site/schemas";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

export const metadata: Metadata = {
  title: "Contact us",
  description: "Ask a question, get help with your account, or report a job listing.",
  alternates: { canonical: href("site.contact") },
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** A report's job, only when the slug is well formed and the job's page exists; otherwise null. */
async function reportedJob(topic: string, raw: unknown): Promise<{ slug: string; label: string } | null> {
  if (topic !== "report" || !isJobSlug(raw)) return null;
  const job = await (await getServices()).jobs.get(raw, null);
  return job ? { slug: job.slug, label: `${job.title} at ${job.company.name}` } : null;
}

/**
 * P11 contact. `topic` and `job` come from the URL (the job page's Report link sends
 * `topic=report&job=<slug>`): an unknown topic is "general", a bad or unknown job is dropped.
 */
export default async function ContactPage({ searchParams }: Props) {
  const q = await searchParams;
  const topic = topicFrom(q.topic);
  const job = await reportedJob(topic, q.job);
  return (
    <div className="mx-auto w-full max-w-[680px] px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <h1 className="text-[32px] font-extrabold leading-tight md:text-[40px]">Contact us</h1>
      <p className="mb-8 mt-3 text-lg text-muted">Ask a question, get help with your account, or report a job listing. We reply by email.</p>
      <ContactForm topic={topic} job={job} />
    </div>
  );
}
