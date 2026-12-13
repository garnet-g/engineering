"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { buttonClasses, type ButtonVariant } from "./Button";
import { focusables, trapTab } from "./focus";
import { Icon } from "./Icon";

type Props = {
  title: string;
  /** Text of the button that opens the modal. */
  triggerLabel: string;
  triggerVariant?: ButtonVariant;
  /** Body. Any element with `data-modal-close` closes the modal when clicked. */
  children: ReactNode;
};

/**
 * Modal dialog with its own trigger. Focus moves inside on open and is trapped there; Escape,
 * the close button, a backdrop click or a `data-modal-close` element closes it and returns focus
 * to the trigger. Page scroll is locked while open.
 */
export function Modal({ title, triggerLabel, triggerVariant = "secondary", children }: Props) {
  const [open, setOpen] = useState(false);
  const titleId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const items = focusables(panelRef.current);
    // Prefer the first control in the body over the close button.
    (items[1] ?? items[0] ?? panelRef.current)?.focus();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  function onKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    trapTab(e, panelRef.current);
  }

  function onClick(e: MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("[data-modal-close]")) close();
  }

  return (
    <>
      <button ref={triggerRef} type="button" aria-haspopup="dialog" className={buttonClasses(triggerVariant)} onClick={() => setOpen(true)}>
        {triggerLabel}
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-50 grid place-items-center p-4">
            <div aria-hidden="true" className="absolute inset-0 bg-ink/45" onClick={close} />
            <div
              ref={panelRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              onKeyDown={onKeyDown}
              onClick={onClick}
              className="page-fade relative w-full max-w-lg rounded-card bg-white text-ink shadow-card"
            >
              <div className="flex items-center justify-between gap-4 border-b border-line py-2 pl-6 pr-2">
                <h2 id={titleId} className="text-lg font-bold">
                  {title}
                </h2>
                <button type="button" aria-label="Close" onClick={close} className="grid h-11 w-11 place-items-center rounded-full hover:bg-sand">
                  <Icon name="x" />
                </button>
              </div>
              <div className="p-6">{children}</div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
