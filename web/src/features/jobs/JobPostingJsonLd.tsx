import type { JobDetail } from "@/contracts/jobs";

const EMPLOYMENT_TYPES: Record<string, string> = {
  "Full-time": "FULL_TIME",
  "Part-time": "PART_TIME",
  Contract: "CONTRACTOR",
  Temporary: "TEMPORARY",
  Internship: "INTERN",
  Graduate: "FULL_TIME",
};

/** Google JobPosting structured data for a job (port of the Flask `jobposting_jsonld` macro). */
export function jobPostingData(job: JobDetail): Record<string, unknown> {
  const data: Record<string, unknown> = {
    "@context": "https://schema.org/",
    "@type": "JobPosting",
    title: job.title,
    description: job.descriptionHtml || job.title,
    datePosted: job.postedAt,
    employmentType: EMPLOYMENT_TYPES[job.type] ?? "OTHER",
    hiringOrganization: { "@type": "Organization", name: job.company.name },
    jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: job.location, addressCountry: "KE" } },
  };
  if (job.expiresAt) data.validThrough = job.expiresAt;
  if (job.remote) data.jobLocationType = "TELECOMMUTE";
  const money = job.salaryMin ?? job.salaryMax;
  if (money) {
    const value: Record<string, unknown> = { "@type": "QuantitativeValue", unitText: "MONTH" };
    if (job.salaryMin) value.minValue = job.salaryMin.amount;
    if (job.salaryMax) value.maxValue = job.salaryMax.amount;
    data.baseSalary = { "@type": "MonetaryAmount", currency: money.currency, value };
  }
  return data;
}

/** JSON for a <script> element: `<`, `>` and `&` are escaped so text cannot close the tag. */
export function safeJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

export function JobPostingJsonLd({ job }: { job: JobDetail }) {
  // One of the two allowed uses of dangerouslySetInnerHTML: JSON-LD with < escaped.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: safeJson(jobPostingData(job)) }} />;
}
