"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type ChangeEvent, type FocusEvent, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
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

/** Selects and discipline chips: the controls that apply a filter without pressing Search. */
function isInstant(t: EventTarget | null): t is HTMLSelectElement | HTMLInputElement {
  return t instanceof HTMLSelectElement || (t instanceof HTMLInputElement && t.type === "radio");
}

/**
 * Search box, discipline chips and the secondary filters (inline from md, a sheet below it).
 * A plain GET form to /jobs, so it works without JavaScript. With JavaScript it pushes a clean URL
 * inside a transition (no full reload) and marks the results aria-busy meanwhile.
 *
 * When filters apply (WCAG 3.2.2, On Input):
 * - Search (submit): at once; focus then moves to the results heading.
 * - A chip or select changed with the pointer: at once; focus stays on that control.
 * - Changed with the keyboard (arrow keys move a radio group and a closed select): nothing happens
 *   until the user presses Enter (or Space on a chip), or leaves the select or the chip group.
 *   Focus stays on the control; the live region announces the new count.
 * - In the open mobile sheet nothing applies until "Show results".
 */
export function JobFiltersBar({ filters }: { filters: JobFilters }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [navigations, setNavigations] = useState(0);
  const sheetOpen = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  /** The last input came from a pointer (mouse, touch, pen) rather than the keyboard. */
  const pointer = useRef(false);
  /** A keyboard change is waiting to be applied. */
  const dirty = useRef(false);
  const filtersKey = JSON.stringify(filters);

  useEffect(() => {
    document.getElementById(RESULTS_ID)?.setAttribute("aria-busy", String(pending));
  }, [pending]);

  useEffect(() => {
    if (navigations > 0) document.getElementById(RESULTS_TITLE_ID)?.focus();
  }, [navigations]);

  // Show the filters now in force without remounting the form, so focus stays where it is.
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const f = JSON.parse(filtersKey) as JobFilters;
    const set = (name: string, value: string) => {
      const el = form.elements.namedItem(name);
      if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.value = value;
    };
    set("q", f.q);
    set("location", f.location ?? "");
    set("type", f.type ?? "");
    set("salary_min", f.salaryMin === null ? "" : String(f.salaryMin));
    set("posted_within", f.postedWithin === null ? "" : String(f.postedWithin));
    set("sort", f.sort);
    for (const radio of form.querySelectorAll<HTMLInputElement>('input[name="discipline"]')) {
      radio.checked = radio.value === (f.discipline ?? "");
    }
    dirty.current = false;
  }, [filtersKey]);

  function navigate(form: HTMLFormElement, focusResults: boolean) {
    dirty.current = false;
    const next = parseJobFilters(formParams(form));
    const url = href("jobs.list", {}, filtersToQuery(next, { page: null }));
    startTransition(() => {
      if (focusResults) setNavigations((n) => n + 1);
      router.push(url, { scroll: false });
    });
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    navigate(e.currentTarget, true);
  }

  function onChange(e: ChangeEvent<HTMLFormElement>) {
    if (!isInstant(e.target) || sheetOpen.current) return;
    if (pointer.current) navigate(e.currentTarget, false);
    else dirty.current = true;
  }

  function onKeyDown(e: KeyboardEvent<HTMLFormElement>) {
    pointer.current = false;
    if (e.key === "Enter" && isInstant(e.target) && !sheetOpen.current) {
      e.preventDefault(); // not a submit: keep focus on the control
      navigate(e.currentTarget, false);
    }
  }

  function onKeyUp(e: KeyboardEvent<HTMLFormElement>) {
    const t = e.target;
    if (e.key === " " && t instanceof HTMLInputElement && t.type === "radio" && dirty.current && !sheetOpen.current) {
      navigate(e.currentTarget, false);
    }
  }

  function onBlur(e: FocusEvent<HTMLFormElement>) {
    if (!dirty.current || sheetOpen.current || !isInstant(e.target)) return;
    const next = e.relatedTarget;
    // Moving between chips with the arrow keys is not leaving the group.
    if (e.target instanceof HTMLInputElement && next instanceof HTMLInputElement && next.name === e.target.name) return;
    navigate(e.currentTarget, false);
  }

  const salaryOther = filters.salaryMin !== null && !(SALARY_STEPS as readonly number[]).includes(filters.salaryMin);

  return (
    <form
      ref={formRef}
      id="job-filters"
      method="get"
      action={href("jobs.list")}
      role="search"
      aria-label="Search and filter jobs"
      onSubmit={onSubmit}
      onChange={onChange}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={onBlur}
      onPointerDown={() => (pointer.current = true)}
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
