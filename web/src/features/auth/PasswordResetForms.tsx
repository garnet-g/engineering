"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/forms/Field";
import { FocusOnError } from "@/components/forms/FocusOnError";
import { FormErrors } from "@/components/forms/FormErrors";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Icon } from "@/components/ui/Icon";
import { formError, idleForm } from "@/contracts/core";
import { href } from "@/lib/routes";
import { forgotAction, resetAction } from "./actions";
import { PasswordInput } from "./PasswordInput";
import { PASSWORD_HINT } from "./constants";

/** A09: one neutral confirmation, whether or not an account matches. */
export function ForgotForm() {
  const [state, action] = useActionState(forgotAction, idleForm());
  if (state.status === "ok") {
    return (
      <div className="grid gap-5">
        <div role="status" className="flex items-start gap-3 rounded-2xl bg-success-soft px-4 py-3 text-[15px] text-success">
          <Icon name="check" className="mt-0.5" />
          <p>{state.message}</p>
        </div>
        <Link href={href("auth.login")} className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
          Back to log in
        </Link>
      </div>
    );
  }
  return (
    <form action={action} noValidate className="grid gap-5">
      <FocusOnError state={state} />
      <FormErrors state={state} />
      <Field
        name="identifier"
        label="Email or phone number"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        required
        maxLength={254}
        defaultValue={state.values.identifier}
        error={formError(state, "identifier")}
      />
      <SubmitButton pendingLabel="Sending…" className="w-full">
        Send reset link
      </SubmitButton>
    </form>
  );
}

/** A10: the token from the emailed link rides in a hidden field only. */
export function ResetForm({ token }: { token: string }) {
  const [state, action] = useActionState(resetAction, idleForm());
  return (
    <form action={action} noValidate className="grid gap-5">
      <FocusOnError state={state} />
      <FormErrors state={state} />
      <input type="hidden" name="token" value={token} />
      <PasswordInput name="password" label="New password" autoComplete="new-password" hint={PASSWORD_HINT} error={formError(state, "password")} />
      <PasswordInput name="confirm" label="Type it again" autoComplete="new-password" error={formError(state, "confirm")} />
      <SubmitButton pendingLabel="Saving…" className="w-full">
        Set new password
      </SubmitButton>
    </form>
  );
}
