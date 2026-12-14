"use client";

import { useActionState } from "react";
import { FocusOnError } from "@/components/forms/FocusOnError";
import { FormErrors } from "@/components/forms/FormErrors";
import { describedBy, Help, INPUT, LABEL } from "@/components/forms/Help";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { formError, idleForm, type FormState } from "@/contracts/core";
import { cx } from "@/lib/cx";
import { resendAction, verifyPhoneAction } from "./actions";
import { ResendCountdown } from "./ResendCountdown";

/** A 6-digit code field: numeric keyboard, one-time-code autofill from SMS or an authenticator. */
export function CodeField({ error, label = "6-digit code" }: { error?: string; label?: string }) {
  const id = "f-code";
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        name="code"
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        maxLength={6}
        required
        className={cx(INPUT, "max-w-[12rem] font-mono text-xl tracking-[0.3em]")}
        {...describedBy(id, undefined, error)}
      />
      <Help id={id} error={error} />
    </div>
  );
}

/** A08: the phone code form. */
export function OtpForm() {
  const [state, action] = useActionState(verifyPhoneAction, idleForm());
  return (
    <form action={action} noValidate className="grid gap-5">
      <FocusOnError state={state} />
      <FormErrors state={state} />
      <CodeField error={formError(state, "code")} />
      <div>
        <SubmitButton pendingLabel="Checking…" className="w-full sm:w-auto">
          Verify phone
        </SubmitButton>
      </div>
    </form>
  );
}

/**
 * "Send another" for the email link (A07) or the phone code (A08), with the 60 s countdown. A
 * successful send restarts the countdown; `coolingOnLoad` starts it at once (a link was just sent).
 */
export function ResendForm({ channel, label, coolingOnLoad = false }: { channel: "email" | "phone"; label: string; coolingOnLoad?: boolean }) {
  const initial: FormState = idleForm({ channel });
  const [state, action] = useActionState(resendAction, initial);
  const sent = state.status === "ok" ? state.values.sent : undefined;
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="channel" value={channel} />
      {state.status === "ok" && state.message && (
        <p role="status" className="rounded-2xl bg-success-soft px-4 py-3 text-[15px] text-success">
          {state.message}
        </p>
      )}
      <FocusOnError state={state} />
      <FormErrors state={state} />
      <div>
        <ResendCountdown key={sent ?? "initial"} cooling={sent !== undefined || coolingOnLoad}>
          {label}
        </ResendCountdown>
      </div>
    </form>
  );
}
