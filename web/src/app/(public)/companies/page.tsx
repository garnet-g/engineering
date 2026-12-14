import type { Metadata } from "next";
import { cache } from "react";
import { CompanyCard } from "@/components/cards/CompanyCard";
import { INPUT, LABEL } from "@/components/forms/Help";
import { buttonClasses } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";
import { Pagination } from "@/components/ui/Pagination";
import { parseDirectoryQuery, type DirectoryQuery } from "@/features/companies/directory";
import { cx } from "@/lib/cx";
import { href } from "@/lib/routes";
import { getServices } from "@/services";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/** One directory lookup per request for metadata and page. */
const loadDirectory = cache(async (q: string, page: number) => (await getServices()).employers.directory(q, page));

function pageHref(query: DirectoryQuery, n: number): string {
  const qs: Record<string, string> = {};
  if (query.q) qs.q = query.q;
  if (n > 1) qs.page = String(n);
  return href("employers.directory", {}, qs);
}

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const query = parseDirectoryQuery(await searchParams);
  const result = await loadDirectory(query.q, query.page);
  const title = query.q ? `Employers matching “${query.q}”` : result.page > 1 ? `Employers, page ${result.page}` : "Employers hiring engineers";
  const description = "Engineering employers in Kenya: consultancies, contractors, utilities and software firms. See who is verified and their open roles.";
  return query.q
    ? { title, description, robots: { index: false, follow: true } }
    : { title, description, alternates: { canonical: pageHref(query, result.page) } };
}

/** P07 employer directory: a GET search form and a grid of employer cards. */
export default async function DirectoryPage({ searchParams }: Props) {
  const query = parseDirectoryQuery(await searchParams);
  const result = await loadDirectory(query.q, query.page);
  return (
    <div className="mx-auto w-full max-w-[1240px] px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <h1 className="text-[32px] font-extrabold leading-tight md:text-[40px]">Employers</h1>
      <p className="mt-2 text-muted">Companies hiring engineers on Engineers Co. Verified employers have been checked by us.</p>

      <form role="search" action={href("employers.directory")} method="get" className="mt-6 flex max-w-[560px] items-end gap-2.5">
        <div className="min-w-0 flex-1">
          <label htmlFor="company-q" className={LABEL}>
            Search employers
          </label>
          <input id="company-q" type="search" name="q" defaultValue={query.q} maxLength={100} placeholder="Name or industry" className={INPUT} />
        </div>
        <button type="submit" className={cx(buttonClasses("primary"), "min-h-12")}>
          <Icon name="search" />
          <span className="sr-only sm:not-sr-only">Search</span>
        </button>
      </form>

      <p role="status" className="mt-6 text-sm text-muted">
        {result.total} employer{result.total === 1 ? "" : "s"}
      </p>
      {result.items.length > 0 ? (
        <ul role="list" className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {result.items.map((c) => (
            <li key={c.slug}>
              <CompanyCard company={c} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="mt-3">
          <EmptyState
            level={2}
            icon="building"
            title="No employers match"
            text={query.q ? "Try a shorter search, or another word for the industry." : "There are no employers listed yet."}
            action={query.q ? { label: "Show all employers", href: href("employers.directory") } : undefined}
          />
        </div>
      )}
      <Pagination page={result} hrefFor={(n) => pageHref(query, n)} />
    </div>
  );
}
