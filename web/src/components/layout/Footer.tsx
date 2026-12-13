import Link from "next/link";
import { href } from "@/lib/routes";

const COLUMNS: { title: string; links: { label: string; href: string }[] }[] = [
  {
    title: "Engineers",
    links: [
      { label: "Browse jobs", href: href("jobs.list") },
      { label: "Job alerts", href: href("jobs.alerts") },
      { label: "Profile", href: href("profiles.overview") },
    ],
  },
  {
    title: "Employers",
    links: [
      { label: "Post a job", href: href("jobs.post_new") },
      { label: "Pricing", href: href("billing.pricing") },
      { label: "Verification", href: href("site.help") },
    ],
  },
  {
    title: "Company",
    links: [
      { label: "About", href: href("site.about") },
      { label: "Privacy", href: href("site.privacy") },
      { label: "Terms", href: href("site.terms") },
    ],
  },
];

/** Site footer. Every link is a 44px target. Extra bottom padding below md clears the tab bar. */
export function Footer() {
  return (
    <footer className="mt-5 bg-sand pb-28 pt-11 text-sm text-muted md:pb-11">
      <div className="mx-auto flex w-full max-w-[1240px] flex-wrap justify-between gap-x-16 gap-y-8 px-4 sm:px-6">
        <div className="max-w-[28ch]">
          <p className="mb-2 font-heading text-base font-bold text-ink">Engineers Co</p>
          <p>Jobs for engineers in Kenya and across Africa.</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-16 gap-y-6 sm:grid-cols-3">
          {COLUMNS.map((col) => (
            <div key={col.title}>
              <h2 className="mb-1 font-body text-sm font-bold tracking-normal text-ink">{col.title}</h2>
              <ul>
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link href={l.href} className="inline-flex min-h-11 min-w-11 items-center hover:text-ink hover:underline">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
