"use client";

import { useEffect, useRef } from "react";
import type { FormState } from "@/contracts/core";

/**
 * Put inside a form that uses useActionState. After each failed submit (a new error state) moves
 * focus to the first invalid field, so a screen reader reads its label and linked error; with no
 * field errors, to the FormErrors summary (role="alert", tabIndex -1). Renders an empty hidden span.
 */
export function FocusOnError({ state }: { state: FormState }) {
  const anchor = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (state.status !== "error") return;
    const form = anchor.current?.closest("form");
    if (!form) return;
    const target = form.querySelector<HTMLElement>('[aria-invalid="true"]') ?? form.querySelector<HTMLElement>('[role="alert"]');
    target?.focus();
  }, [state]);
  return <span ref={anchor} hidden />;
}
