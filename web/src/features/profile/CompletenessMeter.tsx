import Link from "next/link";
import { MIN_COMPLETENESS_TO_APPLY } from "@/contracts/applications";
import type { Completeness } from "@/contracts/profiles";
import { cx } from "@/lib/cx";
import { href } from "@/lib/routes";

/**
 * Profile completeness: a labelled meter, the percentage, and (unless `compact`) what is still
 * missing, each linking to its step. Below 60 percent it says applying needs more.
 */
export function CompletenessMeter({ completeness, compact = false, headingLevel = 2 }: { completeness: Completeness; compact?: boolean; headingLevel?: 2 | 3 }) {
  const { percent, missing } = completeness;
  const H = headingLevel === 2 ? "h2" : "h3";
  const low = percent < MIN_COMPLETENESS_TO_APPLY;
  return (
    <section aria-labelledby="completeness-title" className="rounded-card border border-line bg-white p-5">
      <H id="completeness-title" className="flex items-baseline justify-between gap-3 text-lg font-bold">
        Profile strength <span className="font-heading text-[26px] font-extrabold">{percent}%</span>
      </H>
      <div
        role="meter"
        aria-labelledby="completeness-title"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent} percent complete`}
        className="mt-3 h-2.5 overflow-hidden rounded-full bg-sand"
      >
        <div className={cx("h-full rounded-full", low ? "bg-accent-dark" : "bg-success")} style={{ width: `${percent}%` }} />
      </div>
      {low && <p className="mt-3 text-sm">You need at least {MIN_COMPLETENESS_TO_APPLY}% to apply for jobs.</p>}
      {!compact && missing.length > 0 && (
        <>
          <p className="mt-3 text-sm font-semibold">Still to do</p>
          <ul className="mt-1 grid gap-0.5 text-sm">
            {missing.map((m) => (
              <li key={m.step}>
                <Link href={href("profiles.edit_step", { step: m.step })} className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-accent-dark">
                  {m.label}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      {!compact && missing.length === 0 && <p className="mt-3 text-sm">Every section is done.</p>}
    </section>
  );
}
