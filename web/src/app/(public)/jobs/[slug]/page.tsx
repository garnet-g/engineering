import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { CompanyTile } from "@/components/cards/CompanyTile";
import { SkillTag } from "@/components/forms/Chip";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import type { JobDetail } from "@/contracts/jobs";
import { isGone, loadJob } from "@/features/jobs/detail";
import { JobGone } from "@/features/jobs/JobGone";
import { JobGrid } from "@/features/jobs/JobListView";
import { currentViewer } from "@/features/jobs/list";
import { JobPostingJsonLd } from "@/features/jobs/JobPostingJsonLd";
import { SaveButton } from "@/features/jobs/SaveButton";
import { formatDate, formatMoneyRange, timeAgo } from "@/lib/format";
import { href } from "@/lib/routes";
import { now } from "@/services";

type Props = { params: Promise<{ slug: string }> };

async function jobOr404({ params }: Props): Promise<JobDetail> {
  const { slug } = await params;
  const job = await loadJob(slug);
  if (!job) notFound();
  return job;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const job = await jobOr404(props);
  const co = job.company.name;
  if (isGone(job.status)) {
    return {
      title: `${job.title} at ${co} (closed)`,
      description: `This ${job.title} role at ${co} is closed. See similar ${job.discipline.toLowerCase()} engineering roles.`,
      robots: { index: false, follow: true },
    };
  }
  const salary = formatMoneyRange(job.salaryMin, job.salaryMax);
  const canonical = href("jobs.detail", { slug: job.slug });
  return {
    title: `${job.title} at ${co}, ${job.location}`,
    description: `${job.title} at ${co}, ${job.location}. ${job.type}${salary ? `, ${salary} a month` : ""}. ${job.discipline} engineering role. Apply with your Engineers Co profile.`,
    alternates: { canonical },
    openGraph: {
      type: "website",
      title: `${job.title} at ${co}`,
      description: `${job.location} · ${job.type}${salary ? ` · ${salary} a month` : ""}`,
      url: canonical,
    },
  };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <>
      <h2 className="mb-2.5 mt-8 text-[22px] font-bold">{title}</h2>
      {children}
    </>
  );
}

function Ticks({ items }: { items: string[] }) {
  return (
    <ul className="grid gap-2 text-[#3d372f]">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5">
          <Icon name="check" className="mt-0.5 text-success" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

/** P04 job detail. Expired and closed jobs are normally answered by the middleware (410, gone page). */
export default async function JobPage(props: Props) {
  const job = await jobOr404(props);
  const viewer = await currentViewer();
  // Reached without the middleware (matcher gap): still never offer to apply to a gone job.
  if (isGone(job.status)) return <JobGone job={job} viewer={viewer} />;
  if (job.status !== "live") notFound();

  const co = job.company;
  const salary = formatMoneyRange(job.salaryMin, job.salaryMax);
  const facts: [string, string][] = [
    ["Type", job.type],
    ["Discipline", job.discipline],
    ["Registration", job.registrationRequired ?? "Not needed"],
    ["Applicants", String(job.applicantCount)],
  ];

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-6">
      <Link
        href={href("jobs.list")}
        className="my-3 inline-flex min-h-11 items-center gap-1.5 rounded-btn pr-2 text-sm font-semibold hover:underline md:my-4"
      >
        <Icon name="back" />
        All jobs
      </Link>
      <CompanyTile name={co.name} variant="banner" />

      <div className="grid gap-8 pb-16 pt-7 lg:grid-cols-[minmax(0,1fr)_380px] lg:gap-16">
        <article className="min-w-0">
          <h1 className="text-[30px] font-extrabold leading-[1.05] md:text-[40px]">{job.title}</h1>
          <p className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[15px] text-muted">
            <span>{co.name}</span>
            <span className="inline-flex items-center gap-1.5">
              <Icon name="pin" className="!h-[18px] !w-[18px]" />
              {job.location}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Icon name="clock" className="!h-[18px] !w-[18px]" />
              Posted <time dateTime={job.postedAt}>{timeAgo(job.postedAt, now())}</time>
            </span>
          </p>
          <dl className="mt-5 flex flex-wrap gap-3 border-b border-line pb-6">
            {facts.map(([label, value]) => (
              <div key={label} className="rounded-[14px] bg-sand px-[18px] py-3 text-[13px] text-muted">
                <dt>{label}</dt>
                <dd className="text-base font-semibold text-ink">{value}</dd>
              </div>
            ))}
          </dl>

          <Section title="About the role">
            {/* descriptionHtml is sanitised by the backend: one of the two allowed raw-HTML uses. */}
            <div className="text-[#3d372f] [&_p+p]:mt-3" dangerouslySetInnerHTML={{ __html: job.descriptionHtml }} />
          </Section>
          {job.responsibilities.length > 0 && (
            <Section title="What you will do">
              <Ticks items={job.responsibilities} />
            </Section>
          )}
          {job.requirements.length > 0 && (
            <Section title="What we are looking for">
              <Ticks items={job.requirements} />
            </Section>
          )}
          {job.skills.length > 0 && (
            <Section title="Tools and skills">
              <ul aria-label="Skills" className="flex flex-wrap gap-2">
                {job.skills.map((s) => (
                  <li key={s}>
                    <SkillTag>{s}</SkillTag>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </article>

        <aside
          aria-label="Apply for this role"
          className="self-start rounded-[24px] border border-line bg-white p-6 shadow-card lg:sticky lg:top-[100px]"
        >
          {salary ? (
            <p className="font-heading text-[28px] font-extrabold leading-tight">
              {salary} <span className="font-body text-[15px] font-medium text-muted">/ month</span>
            </p>
          ) : (
            <p className="font-heading text-[22px] font-extrabold">Salary not listed</p>
          )}
          {job.expiresAt && <p className="mt-1 text-sm text-muted">Closes {formatDate(job.expiresAt)}</p>}
          <div className="mt-5 grid gap-2.5">
            <Button href={href("jobs.apply", { slug: job.slug })} className="w-full py-3.5">
              Apply with your profile
            </Button>
            <SaveButton job={job} viewer={viewer} variant="button" />
          </div>
          <hr className="my-5 border-line" />
          <div className="flex items-center gap-3">
            <CompanyTile name={co.name} />
            <div className="min-w-0">
              <Link href={href("employers.public", { slug: co.slug })} className="block font-bold hover:underline">
                {co.name}
              </Link>
              <VerifiedBadge verified={co.verified} />
            </div>
          </div>
          <p className="mt-4 flex gap-2 text-[13px] text-muted">
            <Icon name="flag" className="mt-0.5 !h-4 !w-4" />
            <span>
              Never pay to apply.{" "}
              <Link
                href={href("site.contact", {}, { topic: "report", job: job.slug })}
                className="underline underline-offset-2 hover:text-ink"
              >
                Report this listing
              </Link>{" "}
              if something looks wrong.
            </span>
          </p>
        </aside>
      </div>

      {job.similar.length > 0 && (
        <section aria-labelledby="similar-title" className="pb-16">
          <div className="mb-[22px] flex items-end justify-between gap-4">
            <h2 id="similar-title" className="text-2xl font-bold md:text-[30px]">
              Similar roles
            </h2>
            <Link
              href={href("jobs.by_discipline", { discipline: job.discipline.toLowerCase() })}
              className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-4"
            >
              {`More ${job.discipline.toLowerCase()} roles`}
            </Link>
          </div>
          <JobGrid jobs={job.similar} viewer={viewer} />
        </section>
      )}
      <JobPostingJsonLd job={job} />
    </div>
  );
}
