import Link from "next/link";
import { VerifiedBadge } from "@/components/ui/VerifiedBadge";
import { href } from "@/lib/routes";
import { CompanyTile } from "./CompanyTile";

/** The fields of `Company` (Task 6) a card needs. */
export type CompanyCardData = { slug: string; name: string; industry: string | null; verified: boolean; openJobs: number };

export const ROW_CARD = "relative flex items-center gap-3.5 rounded-card border border-line bg-white p-4 transition-colors hover:border-ink";
export const STRETCHED =
  "after:absolute after:inset-0 after:rounded-card after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-[3px] focus-visible:after:outline-offset-2 focus-visible:after:outline-teal";

export function CompanyCard({ company }: { company: CompanyCardData }) {
  const n = company.openJobs;
  return (
    <article className={ROW_CARD}>
      <CompanyTile name={company.name} />
      <div className="min-w-0">
        <h3 className="truncate text-base font-bold leading-tight">
          <Link href={href("employers.public", { slug: company.slug })} className={STRETCHED}>
            {company.name}
          </Link>
        </h3>
        <p className="text-sm text-muted">
          {company.industry && `${company.industry} · `}
          {n} open role{n === 1 ? "" : "s"}
        </p>
        <div className="mt-1">
          <VerifiedBadge verified={company.verified} />
        </div>
      </div>
    </article>
  );
}
