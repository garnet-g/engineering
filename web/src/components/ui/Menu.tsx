"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { focusables, trapTab } from "./focus";

type Props = {
  /** Accessible name of the trigger button. */
  label: string;
  /** What the trigger shows (avatar, icon, text). Decorative: the name comes from `label`. */
  trigger: ReactNode;
  triggerClassName?: string;
  /** Links, buttons and forms; each focusable child is one item. */
  children: ReactNode;
  align?: "start" | "end";
  placement?: "down" | "up";
  panelClassName?: string;
};

/**
 * Disclosure menu. Opening focuses the first item; arrow keys, Home and End move between items;
 * Tab stays inside while open; Escape closes and returns focus to the trigger; a click outside or
 * on an item closes it.
 */
export function Menu({ label, trigger, triggerClassName, children, align = "end", placement = "down", panelClassName }: Props) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    focusables(panelRef.current)[0]?.focus();
    const onPointer = (e: Event) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [open]);

  function close(returnFocus: boolean) {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close(true);
      return;
    }
    if (trapTab(e, panelRef.current)) return;
    const items = focusables(panelRef.current);
    if (items.length === 0) return;
    const at = items.indexOf(document.activeElement as HTMLElement);
    let next: number | null = null;
    if (e.key === "ArrowDown") next = (at + 1) % items.length;
    else if (e.key === "ArrowUp") next = (at - 1 + items.length) % items.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = items.length - 1;
    if (next !== null) {
      e.preventDefault();
      items[next]!.focus();
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((o) => !o)}
        className={triggerClassName}
      >
        {trigger}
      </button>
      {open && (
        <div
          ref={panelRef}
          id={id}
          onKeyDown={onKeyDown}
          onClick={(e) => {
            const t = e.target as HTMLElement;
            // Following a link or pressing a non-submit button closes the menu; submit buttons
            // keep it open so the form still posts.
            if (t.closest("a[href]") || t.closest("button:not([type=submit])")) setOpen(false);
          }}
          className={cx(
            "absolute z-40 w-60 rounded-2xl border border-line bg-white p-1.5 shadow-card",
            align === "end" ? "right-0" : "left-0",
            placement === "down" ? "top-full mt-2" : "bottom-full mb-2",
            "[&_a]:flex [&_a]:min-h-11 [&_a]:w-full [&_a]:items-center [&_a]:gap-2.5 [&_a]:rounded-xl [&_a]:px-3 [&_a]:text-sm [&_a]:font-medium [&_a:hover]:bg-sand",
            "[&_button]:flex [&_button]:min-h-11 [&_button]:w-full [&_button]:items-center [&_button]:gap-2.5 [&_button]:rounded-xl [&_button]:px-3 [&_button]:text-left [&_button]:text-sm [&_button]:font-medium [&_button:hover]:bg-sand",
            panelClassName,
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}
