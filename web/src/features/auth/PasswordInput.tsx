"use client";

import { useEffect, useState } from "react";
import { describedBy, Help, INPUT, LABEL, RequiredMark } from "@/components/forms/Help";
import { cx } from "@/lib/cx";

type Props = {
  name: string;
  label: string;
  autoComplete: "current-password" | "new-password";
  hint?: string;
  error?: string;
  id?: string;
  required?: boolean;
};

/**
 * A password field with a Show/Hide toggle. The toggle appears once JavaScript runs (without it the
 * field is a plain password input). The value is never pre-filled: a password is not sent back.
 */
export function PasswordInput({ name, label, autoComplete, hint, error, id = `f-${name}`, required = true }: Props) {
  const [ready, setReady] = useState(false);
  const [shown, setShown] = useState(false);
  useEffect(() => setReady(true), []);
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
        {required && <RequiredMark />}
      </label>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={shown ? "text" : "password"}
          autoComplete={autoComplete}
          required={required}
          spellCheck={false}
          autoCapitalize="none"
          className={cx(INPUT, ready && "pr-[84px]")}
          {...describedBy(id, hint, error)}
        />
        {ready && (
          <button
            type="button"
            aria-controls={id}
            aria-pressed={shown}
            aria-label={shown ? "Hide password" : "Show password"}
            onClick={() => setShown((s) => !s)}
            className="absolute inset-y-0 right-0 my-auto mr-1 h-11 min-w-[76px] rounded-btn px-3 text-sm font-semibold text-teal hover:bg-sand"
          >
            {shown ? "Hide" : "Show"}
          </button>
        )}
      </div>
      <Help id={id} hint={hint} error={error} />
    </div>
  );
}
