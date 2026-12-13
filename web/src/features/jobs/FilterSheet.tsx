"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { focusables, trapTab } from "@/components/ui/focus";
import { CHIP } from "@/components/forms/Chip";
import { cx } from "@/lib/cx";
import { href } from "@/lib/routes";

export const FILTER_PANEL_ID = "filter-panel";

type Props = {
  /** How many sheet filters are set; shown as a badge on the toggle. */
  count: number;
  /** Told when the sheet opens or closes (the filter bar holds back auto-submit while it is open). */
  onOpenChange?: (open: boolean) => void;
  children: ReactNode;
};

/**
 * The secondary filters. From md (720px) they sit inline in the filter bar. Below md they are a
 * bottom sheet behind a "Filters" toggle: a modal dialog with focus moved to its title, Tab kept
 * inside, Escape or the close button closing it and returning focus to the toggle.
 * Without JavaScript the toggle is a link to #filter-panel and CSS :target opens the sheet.
 */
export function FilterSheet({ count, onOpenChange, children }: Props) {
  const [open, setOpenState] = useState(false);
  const titleId = useId();
  const toggleRef = useRef<HTMLAnchorElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);

  function setOpen(next: boolean) {
    setOpenState(next);
    onOpenChange?.(next);
  }

  function close() {
    setOpen(false);
    toggleRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    titleRef.current?.focus({ preventScroll: true });
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  function onToggle(e: MouseEvent<HTMLAnchorElement> | KeyboardEvent<HTMLAnchorElement>) {
    e.preventDefault();
    setOpen(!open);
  }

  function onPanelKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!open) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if (focusables(panelRef.current).length > 0) trapTab(e, panelRef.current);
  }

  return (
    <>
      <a
        ref={toggleRef}
        href={`#${FILTER_PANEL_ID}`}
        role="button"
        aria-controls={FILTER_PANEL_ID}
        aria-expanded={open}
        onClick={onToggle}
        onKeyDown={(e) => e.key === " " && onToggle(e)}
        className={cx(CHIP, "shrink-0 border-line bg-white text-ink hover:border-ink md:hidden")}
      >
        <Icon name="list" />
        Filters
        {count > 0 && (
          <span className="inline-grid h-5 min-w-5 place-items-center rounded-full bg-accent-dark px-1.5 text-xs font-semibold text-white">
            <span className="sr-only">(</span>
            {count}
            <span className="sr-only"> set)</span>
          </span>
        )}
      </a>

      <div
        ref={panelRef}
        id={FILTER_PANEL_ID}
        role={open ? "dialog" : undefined}
        aria-modal={open || undefined}
        aria-labelledby={open ? titleId : undefined}
        onKeyDown={onPanelKeyDown}
        className={cx(
          "peer md:flex md:flex-1 md:flex-wrap md:items-end md:gap-3",
          "max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-50 max-md:max-h-[85vh] max-md:flex-col max-md:gap-4",
          "max-md:overflow-y-auto max-md:rounded-t-[24px] max-md:bg-white max-md:p-5 max-md:pb-8 max-md:shadow-card",
          open ? "max-md:flex" : "max-md:hidden max-md:target:flex",
        )}
      >
        <div className="flex items-center justify-between md:hidden">
          <h2 ref={titleRef} id={titleId} tabIndex={-1} className="text-xl font-bold">
            Filters
          </h2>
          <a
            href="#job-filters"
            role="button"
            aria-label="Close filters"
            onClick={(e) => {
              e.preventDefault();
              close();
            }}
            className="grid h-11 w-11 place-items-center rounded-full hover:bg-sand"
          >
            <Icon name="x" />
          </a>
        </div>
        {children}
        <div className="grid gap-2 pt-1 md:hidden">
          <button type="submit" className={buttonClasses("primary", "md", "w-full")} onClick={() => setOpen(false)}>
            Show results
          </button>
          <Link href={href("jobs.list")} className={buttonClasses("ghost", "md", "w-full")}>
            Clear all filters
          </Link>
        </div>
      </div>
      <div
        aria-hidden="true"
        onClick={close}
        className={cx("fixed inset-0 z-40 bg-ink/45 md:hidden", open ? "block" : "hidden peer-target:block")}
      />
    </>
  );
}
