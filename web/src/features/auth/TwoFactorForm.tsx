"use client";

import { useActionState } from "react";
import { Field } from "@/components/forms/Field";
import { FocusOnError } from "@/components/forms/FocusOnError";
import { FormErrors } from "@/components/forms/FormErrors";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { formError, idleForm } from "@/contracts/core";
import { twoFactorAction } from "./actions";
import { CodeField } from "./OtpForm";

/** A02: the authenticator code, or (mode "recovery") one of the account's recovery codes. */
export function TwoFactorForm({ mode }: { mode: "totp" | "recovery" }) {
  const [state, action] = useActionState(twoFactorAction, idleForm({ mode }));
  const error = formError(state, "code");
  return (
    <form action={action} noValidate className="grid gap-5">
      <FocusOnError state={state} />
      <FormErrors state={state} />
      <input type="hidden" name="mode" value={mode} />
      {mode === "recovery" ? (
        <Field name="code" label="Recovery code" autoComplete="off" autoCapitalize="characters" spellCheck={false} required maxLength={21} error={error} />
      ) : (
        <CodeField error={error} />
      )}
      <SubmitButton pendingLabel="Checking…" className="w-full">
        Continue
      </SubmitButton>
    </form>
  );
}
