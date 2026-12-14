import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { STRETCHED } from "@/components/cards/CompanyCard";
import { CompanyTile } from "@/components/cards/CompanyTile";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Toast } from "@/components/ui/Toast";
import { Icon, type IconName } from "@/components/ui/Icon";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { DEFAULT_FILTERS, DISCIPLINES, LOCATIONS, type Discipline } from "@/contracts/jobs";
import { JobGrid } from "@/features/jobs/JobListView";
import { currentViewer, currentViewerId } from "@/features/jobs/list";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

export const metadata: Metadata = {
  title: "Engineering jobs in Kenya",
  description:
    "Jobs for civil, electrical, mechanical and software engineers in Kenya and across Africa. Employers we have checked carry a verified badge.",
  alternates: { canonical: href("home.index") },
};

const ICONS: Record<Discipline, IconName> = { civil: "c-civil", electrical: "c-elec", mechanical: "c-mech", software: "c-soft" };
const DISCIPLINE_LIST = Object.entries(DISCIPLINES) as [Discipline, string][];

const WRAP = "mx-auto w-full max-w-[1240px] px-4 sm:px-6";
const FIELD =
  "block min-w-0 cursor-text rounded-2xl px-[18px] py-3 hover:bg-sand focus-within:outline focus-within:outline-[3px] focus-within:-outline-offset-[3px] focus-within:outline-teal md:rounded-full md:px-6 md:py-2.5";
const CONTROL = "min-h-6 w-full min-w-0 border-0 bg-transparent p-0 text-[15px] text-ink outline-none placeholder:text-muted";
const SEC_LINK = "inline-flex min-h-11 items-center whitespace-nowrap text-sm font-semibold underline underline-offset-4";

const plural = (n: number) => `${n} job${n === 1 ? "" : "s"}`;

function Section({ id, title, link, children }: { id: string; title: string; link?: { label: string; href: string }; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="pt-11">
      <div className="mb-[22px] flex items-end justify-between gap-4">
        <h2 id={id} className="text-2xl font-bold md:text-[30px]">
          {title}
        </h2>
        {link && (
          <Link href={link.href} className={SEC_LINK}>
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

type Props = { searchParams?: Promise<Record<string, string | string[] | undefined>> };

/**
 * P01 home: search, latest jobs, places, employers hiring and disciplines. Every number comes from
 * the services. After logout (A11, `signed_out=1`) a signed-out visitor sees a short confirmation.
 */
export default async function Home({ searchParams }: Props) {
  const signedOut = (await searchParams)?.signed_out === "1";
  const { jobs } = await getServices();
  const viewer = await currentViewer();
  const [latest, cities, hiring, byDiscipline] = await Promise.all([
    jobs.latest(8, await currentViewerId()),
    jobs.cityCounts(),
    jobs.hiringCompanies(6),
    Promise.all(DISCIPLINE_LIST.map(([slug]) => jobs.search({ ...DEFAULT_FILTERS, discipline: slug }, null))),
  ]);
  const disciplines = DISCIPLINE_LIST.map(([slug, label], i) => {
    const page = byDiscipline[i]!;
    return { slug, label, count: page.total, roles: [...new Set(page.items.map((j) => j.title))].slice(0, 5) };
  });

  return (
    <>
      <section className="pb-6 pt-8 md:pb-10 md:pt-16">
        <div className={WRAP}>
          {signedOut && viewer === "anon" && (
            <div className="mb-6 max-w-[560px]">
              <Toast tone="success">You have logged out.</Toast>
            </div>
          )}
          <h1 className="max-w-[18ch] text-[clamp(34px,5.5vw,60px)] font-extrabold leading-[1.05]">
            Engineering jobs in Kenya and across Africa.
          </h1>
          <p className="mb-8 mt-4 max-w-[46ch] text-lg text-muted md:text-[19px]">
            Roles for civil, electrical, mechanical and software engineers. Employers we have checked carry a verified badge.
          </p>
          <form
            method="get"
            action={href("jobs.list")}
            role="search"
            aria-label="Search jobs"
            className="grid max-w-[920px] grid-cols-1 rounded-3xl border border-line bg-white p-1.5 shadow-card md:grid-cols-[1.4fr_1fr_1fr_auto] md:rounded-full md:p-2"
          >
            <label className={FIELD}>
              <span className="block text-xs font-semibold tracking-[.02em]">What</span>
              <input name="q" type="search" maxLength={100} autoComplete="off" placeholder="Role, skill or software, e.g. Civil 3D" className={CONTROL} />
            </label>
            <label className={`${FIELD} rounded-none border-t border-line md:border-l md:border-t-0`}>
              <span className="block text-xs font-semibold tracking-[.02em]">Where</span>
              <select name="location" defaultValue="" className={`${CONTROL} cursor-pointer`}>
                <option value="">Anywhere</option>
                {Object.entries(LOCATIONS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className={`${FIELD} rounded-none border-t border-line md:border-l md:border-t-0`}>
              <span className="block text-xs font-semibold tracking-[.02em]">Discipline</span>
              <select name="discipline" defaultValue="" className={`${CONTROL} cursor-pointer`}>
                <option value="">Any</option>
                {DISCIPLINE_LIST.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" icon="search" className="mt-1.5 rounded-2xl py-3.5 text-base md:mt-0 md:rounded-full md:px-7">
              Search
            </Button>
          </form>
        </div>
      </section>

      <div className={WRAP}>
        <nav aria-label="Disciplines">
          <ul className="no-scrollbar flex gap-6 overflow-x-auto border-b border-line pt-5 md:gap-[34px]">
            {DISCIPLINE_LIST.map(([slug, label]) => (
              <li key={slug} className="shrink-0">
                <Link
                  href={href("jobs.by_discipline", { discipline: slug })}
                  className="flex min-h-11 min-w-11 flex-col items-center gap-2 whitespace-nowrap border-b-2 border-transparent pb-3 text-[13px] font-medium text-muted transition-colors hover:border-ink hover:text-ink"
                >
                  <Icon name={ICONS[slug]} className="!h-[26px] !w-[26px]" />
                  {label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <Section id="latest-title" title="Latest jobs" link={{ label: "See all jobs", href: href("jobs.list") }}>
          {latest.length > 0 ? (
            <JobGrid jobs={latest} viewer={viewer} />
          ) : (
            <EmptyState
              title="No open jobs right now"
              text="Check back soon, or create an alert to hear about new jobs first."
              action={{ label: "Create an alert", href: href("jobs.alerts") }}
            />
          )}
        </Section>

        {cities.length > 0 && (
          <Section id="places-title" title="Where the work is" link={{ label: "All locations", href: href("jobs.list") }}>
            <ul role="list" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4 xl:grid-cols-5">
              {cities.map((c) => (
                <li key={c.slug}>
                  <Link
                    href={href("jobs.by_location", { location: c.slug })}
                    className="block h-full rounded-card border border-line bg-white p-4 transition-[border-color,transform] duration-200 hover:-translate-y-0.5 hover:border-ink sm:p-5"
                  >
                    <b className="block font-heading text-lg font-bold sm:text-xl">{c.city}</b>{" "}
                    <span className="text-sm text-muted">{plural(c.count)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {hiring.length > 0 && (
          <Section id="hiring-title" title="Hiring now" link={{ label: "All employers", href: href("employers.directory") }}>
            <ul role="list" className="grid gap-3.5 md:grid-cols-2 lg:grid-cols-3">
              {hiring.map((co) => (
                <li key={co.slug}>
                  <article className="relative flex items-center gap-3.5 rounded-card border border-line bg-white p-4 transition-colors hover:border-ink">
                    <CompanyTile name={co.name} />
                    <div className="min-w-0">
                      <h3 className="truncate text-base font-bold leading-tight">
                        <Link href={href("employers.public", { slug: co.slug })} className={STRETCHED}>
                          {co.name}
                        </Link>
                      </h3>
                      <VerifiedBadge verified={co.verified} />
                    </div>
                  </article>
                </li>
              ))}
            </ul>
          </Section>
        )}

        <Section id="disc-title" title="Browse by discipline">
          <div className="grid gap-7 sm:grid-cols-2 lg:grid-cols-4">
            {disciplines.map((d) => (
              <div key={d.slug}>
                <h3 className="mb-1.5 flex items-baseline justify-between gap-2 border-b border-line pb-2.5 text-lg font-bold">
                  <Link href={href("jobs.by_discipline", { discipline: d.slug })} className="inline-flex min-h-11 items-center hover:underline">
                    {d.label}
                  </Link>
                  <span className="font-body text-sm font-normal text-muted">{plural(d.count)}</span>
                </h3>
                {d.roles.length > 0 ? (
                  <ul role="list">
                    {d.roles.map((title) => (
                      <li key={title}>
                        <Link
                          href={href("jobs.list", {}, { q: title, discipline: d.slug })}
                          className="flex min-h-11 items-center text-[15px] text-[#4a443b] hover:text-accent-dark hover:underline"
                        >
                          {title}
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="py-1.5 text-[15px] text-muted">No open roles right now.</p>
                )}
              </div>
            ))}
          </div>
        </Section>

        <div className="my-14 flex flex-col items-start justify-between gap-4 rounded-card bg-sand px-7 py-5 font-medium md:flex-row md:items-center">
          <span>Hiring engineers? Post a role and reach them directly.</span>
          <Button href={href("jobs.post_new")} variant="secondary">
            Post a job
          </Button>
        </div>
      </div>
    </>
  );
}
