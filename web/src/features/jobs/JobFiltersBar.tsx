"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ChangeEvent, type FormEvent, type ReactNode } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { CHIP } from "@/components/forms/Chip";
import {
  DISCIPLINES,
  JOB_TYPES,
  LOCATIONS,
  POSTED_WITHIN,
  SALARY_STEPS,
  SORTS,
  type JobFilters,
} from "@/contracts/jobs";
import { cx } from "@/lib/cx";
import { formatMoney } from "@/lib/format";
import { href } from "@/lib/routes";
import { FilterSheet } from "./FilterSheet";
import { filtersToQuery, parseJobFilters, RESULTS_ID, RESULTS_TITLE_ID, sheetFilterCount } from "./filters";


const SELECT =
  "select-chevron min-h-11 w-full cursor-pointer appearance-none rounded-btn border border-line bg-white pl-4 pr-10 text-[15px] text-ink hover:border-ink md:w-auto md:rounded-full md:text-sm";

function Field({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx("grid gap-1", className)}>
      <span className="text-sm font-semibold md:text-xs md:text-muted">{label}</span>
      {children}
    </label>
  );
}

/** Option list for a `{ key: label }` table. */
function options(table: Readonly<Record<string | number, string>>) {
  return Object.entries(table).map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ));
}

/** First value of each field: the same rule parseJobFilters applies to a URL. */
function formParams(form: HTMLFormElement): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of new FormData(form)) if (typeof v === "string" && !(k in out)) out[k] = v;
  return out;
}

/**
 * Search box, discipline chips and the secondary filters (inline from md, a sheet below it).
 * A plain GET form to /jobs, so it works without JavaScript. With JavaScript, submitting or changing
 * a select or chip pushes a clean URL inside a transition (no full reload), the results are marked
 * aria-busy meanwhile, and focus moves to the results heading when the new results are in.
 */
export function JobFiltersBar({ filters }: { filters: JobFilters }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [navigations, setNavigations] = useState(0);
  const sheetOpen = useRef(false);

  useEffect(() => {
    document.getElementById(RESULTS_ID)?.setAttribute("aria-busy", String(pending));
  }, [pending]);

  useEffect(() => {
    if (navigations > 0) document.getElementById(RESULTS_TITLE_ID)?.focus();
  }, [navigations]);

  function navigate(form: HTMLFormElement) {
    const next = parseJobFilters(formParams(form));
    const url = href("jobs.list", {}, filtersToQuery(next, { page: null }));
    startTransition(() => {
      setNavigations((n) => n + 1);
      router.push(url, { scroll: false });
    });
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    navigate(e.currentTarget);
  }

  function onChange(e: ChangeEvent<HTMLFormElement>) {
    const t = e.target as HTMLElement;
    const instant = t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && t.type === "radio");
    // In the open sheet, changes wait for "Show results".
    if (instant && !sheetOpen.current) navigate(e.currentTarget);
  }

  const salaryOther = filters.salaryMin !== null && !(SALARY_STEPS as readonly number[]).includes(filters.salaryMin);

  return (
    <form
      // Remount on a new URL so every control shows the filters now in force.
      key={JSON.stringify(filters)}
      id="job-filters"
      method="get"
      action={href("jobs.list")}
      role="search"
      aria-label="Search and filter jobs"
      onSubmit={onSubmit}
      onChange={onChange}
      className="pt-5 md:pt-6"
    >
      <div className="flex max-w-[640px] items-center gap-2 rounded-full border border-line bg-white py-1.5 pl-4 pr-1.5 shadow-card focus-within:outline focus-within:outline-[3px] focus-within:outline-offset-2 focus-within:outline-teal">
        <Icon name="search" className="text-muted" />
        <label htmlFor="filter-q" className="sr-only">
          Search roles
        </label>
        <input
          id="filter-q"
          type="search"
          name="q"
          defaultValue={filters.q}
          maxLength={100}
          autoComplete="off"
          placeholder="Role, skill or employer, e.g. Civil 3D"
          className="min-h-11 min-w-0 flex-1 border-0 bg-transparent p-0 text-[15px] text-ink outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
        />
        <button type="submit" className={buttonClasses("primary", "sm", "rounded-full px-5")}>
          Search
        </button>
      </div>

      <div className="mt-3">
        <div className="no-scrollbar -mx-4 flex items-center gap-2.5 overflow-x-auto px-4 py-1.5 md:mx-0 md:flex-wrap md:items-end md:gap-x-3 md:gap-y-4 md:overflow-visible md:px-0">
          <FilterSheet count={sheetFilterCount(filters)} onOpenChange={(open) => (sheetOpen.current = open)}>
            <Field label="Location">
              <select name="location" defaultValue={filters.location ?? ""} className={SELECT}>
                <option value="">Any location</option>
                {options(LOCATIONS)}
              </select>
            </Field>
            <Field label="Job type">
              <select name="type" defaultValue={filters.type ?? ""} className={SELECT}>
                <option value="">Any job type</option>
                {options(JOB_TYPES)}
              </select>
            </Field>
            <Field label="Salary">
              <select name="salary_min" defaultValue={filters.salaryMin ?? ""} className={SELECT}>
                <option value="">Any salary</option>
                {SALARY_STEPS.map((amount) => (
                  <option key={amount} value={amount}>{`KES ${amount / 1000}k+ a month`}</option>
                ))}
                {salaryOther && (
                  <option value={filters.salaryMin!}>{`${formatMoney({ amount: filters.salaryMin!, currency: "KES" })}+ a month`}</option>
                )}
              </select>
            </Field>
            <Field label="Posted">
              <select name="posted_within" defaultValue={filters.postedWithin ?? ""} className={SELECT}>
                <option value="">Posted any time</option>
                {options(POSTED_WITHIN)}
              </select>
            </Field>
            <Field label="Sort by" className="md:ml-auto">
              <select name="sort" defaultValue={filters.sort} className={SELECT}>
                {options(SORTS)}
              </select>
            </Field>
          </FilterSheet>

          <div role="radiogroup" aria-label="Discipline" className="flex shrink-0 gap-2.5 md:order-first md:basis-full md:flex-wrap">
            {[["", "All disciplines"] as const, ...Object.entries(DISCIPLINES)].map(([value, label]) => (
              <label
                key={value}
                className={cx(
                  CHIP,
                  // relative: the sr-only radio must be clipped by the scrolling row, or it widens the page on phones.
                  "relative cursor-pointer border-line bg-white text-ink hover:border-ink",
                  "has-[:checked]:border-ink has-[:checked]:bg-ink has-[:checked]:text-white",
                  "has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal",
                )}
              >
                <input type="radio" name="discipline" value={value} defaultChecked={(filters.discipline ?? "") === value} className="sr-only" />
                {label}
              </label>
            ))}
          </div>
        </div>
        {filters.remote && <input type="hidden" name="remote" value="1" />}
      </div>
    </form>
  );
}
