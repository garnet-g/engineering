import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { CompanyTile } from "@/components/cards/CompanyTile";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { isCompany, type Company } from "@/contracts/companies";
import { JobGrid } from "@/features/jobs/JobListView";
import { currentViewer, currentViewerId } from "@/features/jobs/list";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

type Props = { params: Promise<{ slug: string }> };

const loadCompany = cache(async (slug: string) => (await getServices()).employers.getPublic(slug));

async function companyOr404({ params }: Props): Promise<Company> {
  const company: unknown = await loadCompany((await params).slug);
  // Unknown, or a malformed backend answer: 404 rather than a crash part-way through rendering.
  if (!isCompany(company)) notFound();
  return company;
}

/** An http(s) URL to link, or null: anything else (javascript:, data:, junk) is never a link. */
function safeWebsite(url: string | null): URL | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u : null;
  } catch {
    return null;
  }
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const c = await companyOr404(props);
  const canonical = href("employers.public", { slug: c.slug });
  const description = `${c.name}: ${c.industry}. ${c.openJobs} open engineering role${c.openJobs === 1 ? "" : "s"} on Engineers Co.`;
  return { title: `${c.name}: jobs and company profile`, description, alternates: { canonical }, openGraph: { type: "website", title: c.name, description, url: canonical } };
}

/** P08 employer page: cover, about, verified status, open roles. */
export default async function CompanyPage(props: Props) {
  const c = await companyOr404(props);
  const [jobs, viewer] = await Promise.all([
    currentViewerId().then(async (id) => (await getServices()).employers.publicJobs(c.slug, id)),
    currentViewer(),
  ]);
  const site = safeWebsite(c.website);

  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 sm:px-6">
      <Link
        href={href("employers.directory")}
        className="my-3 inline-flex min-h-11 items-center gap-1.5 rounded-btn pr-2 text-sm font-semibold hover:underline md:my-4"
      >
        <Icon name="back" />
        All employers
      </Link>
      <CompanyTile name={c.name} variant="banner" />

      <div className="grid gap-8 pb-10 pt-7 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-16">
        <div className="min-w-0">
          <h1 className="text-[30px] font-extrabold leading-[1.05] md:text-[40px]">{c.name}</h1>
          <p className="mt-2 text-[15px] text-muted">{c.industry}</p>
          <div className="mt-2">
            <VerifiedBadge verified={c.verified} />
          </div>
          <h2 className="mb-2.5 mt-8 text-[22px] font-bold">About</h2>
          <p className="whitespace-pre-line text-[#3d372f]">{c.about}</p>
        </div>
        <aside aria-label="Company facts" className="self-start rounded-[24px] border border-line bg-white p-6 shadow-card">
          <dl className="grid gap-4 text-sm">
            <div>
              <dt className="text-muted">Industry</dt>
              <dd className="font-semibold">{c.industry}</dd>
            </div>
            <div>
              <dt className="text-muted">Size</dt>
              <dd className="font-semibold">{c.size}</dd>
            </div>
            <div>
              <dt className="text-muted">Open roles</dt>
              <dd className="font-semibold">{c.openJobs}</dd>
            </div>
          </dl>
          {site && (
            <a
              href={site.href}
              rel="nofollow noopener noreferrer"
              className="mt-5 inline-flex min-h-11 items-center gap-1.5 break-all text-sm font-semibold underline underline-offset-4"
            >
              Website: {site.host}
            </a>
          )}
        </aside>
      </div>

      <section aria-labelledby="roles-title" className="pb-16">
        <h2 id="roles-title" className="mb-[22px] text-2xl font-bold md:text-[30px]">
          Open roles
        </h2>
        {jobs.length > 0 ? (
          <JobGrid jobs={jobs} viewer={viewer} />
        ) : (
          <EmptyState
            icon="brief"
            title="No open roles right now"
            text={`${c.name} has no jobs open at the moment. See other engineering jobs in the meantime.`}
            action={{ label: "Browse jobs", href: href("jobs.list") }}
          />
        )}
      </section>
    </div>
  );
}
