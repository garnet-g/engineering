"use client";

import { useActionState } from "react";
import { Field } from "@/components/forms/Field";
import { FocusOnError } from "@/components/forms/FocusOnError";
import { FormErrors } from "@/components/forms/FormErrors";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { formError, idleForm } from "@/contracts/core";
import { loginAction } from "./actions";
import { PasswordInput } from "./PasswordInput";

/** A01 sign-in form. Works without JavaScript (a plain POST). `next` is already through safeNext. */
export function LoginForm({ next }: { next: string }) {
  const [state, action] = useActionState(loginAction, idleForm({ next }));
  return (
    <form action={action} noValidate className="grid gap-5">
      <FocusOnError state={state} />
      <FormErrors state={state} />
      <input type="hidden" name="next" value={state.values.next ?? next} />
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
      <PasswordInput name="password" label="Password" autoComplete="current-password" error={formError(state, "password")} />
      <SubmitButton pendingLabel="Logging in…" className="w-full">
        Log in
      </SubmitButton>
    </form>
  );
}
