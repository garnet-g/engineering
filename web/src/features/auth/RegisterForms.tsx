"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Field } from "@/components/forms/Field";
import { FocusOnError } from "@/components/forms/FocusOnError";
import { FormErrors } from "@/components/forms/FormErrors";
import { describedBy, Help } from "@/components/forms/Help";
import { Radio } from "@/components/forms/Radio";
import { Select } from "@/components/forms/Select";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { formError, idleForm, type FormState } from "@/contracts/core";
import { DISCIPLINES } from "@/contracts/jobs";
import { href } from "@/lib/routes";
import { completeAction, registerEmployerAction, registerEngineerAction } from "./actions";
import { PasswordInput } from "./PasswordInput";
import { HONEYPOT, PASSWORD_HINT } from "./constants";

const DISCIPLINE_OPTIONS = Object.entries(DISCIPLINES) as [string, string][];
const LINK = "font-semibold underline underline-offset-2";

/** Required consent with links to the terms and privacy policy (opened in a new tab so the form keeps what was typed). */
function Consent({ state }: { state: FormState }) {
  const id = "f-terms";
  const error = formError(state, "terms");
  return (
    <div>
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-start gap-3 pt-2.5 text-[15px]">
        <input
          type="checkbox"
          id={id}
          name="terms"
          value="1"
          required
          defaultChecked={state.values.terms === "1"}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-line accent-teal"
          {...describedBy(id, undefined, error)}
        />
        <span>
          I accept the{" "}
          <Link href={href("site.terms")} target="_blank" rel="noopener" className={LINK}>
            terms of use
          </Link>{" "}
          and the{" "}
          <Link href={href("site.privacy")} target="_blank" rel="noopener" className={LINK}>
            privacy policy
          </Link>
          .
        </span>
      </label>
      <div className="pl-8">
        <Help id={id} error={error} />
      </div>
    </div>
  );
}

/** Off screen, out of the tab order and hidden from assistive tech: only bots fill it. */
function Honeypot() {
  return (
    <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
      <label htmlFor="f-hp-field">Leave this empty</label>
      <input id="f-hp-field" type="text" name={HONEYPOT} tabIndex={-1} autoComplete="off" defaultValue="" />
    </div>
  );
}

function NewPassword({ state }: { state: FormState }) {
  return <PasswordInput name="password" label="Password" autoComplete="new-password" hint={PASSWORD_HINT} error={formError(state, "password")} />;
}

/** A04 engineer sign-up. Works without JavaScript. */
export function RegisterEngineerForm() {
  const [state, action] = useActionState(registerEngineerAction, idleForm());
  const v = (n: string) => state.values[n];
  const e = (n: string) => formError(state, n);
  return (
    <form action={action} noValidate className="relative grid gap-5">
      <FocusOnError state={state} />
      <FormErrors state={state} />
      <Honeypot />
      <Field name="name" label="Full name" autoComplete="name" required maxLength={80} defaultValue={v("name")} error={e("name")} />
      <Field name="email" label="Email address" type="email" autoComplete="email" required maxLength={254} defaultValue={v("email")} error={e("email")} />
      <Field name="phone" label="Phone number" type="tel" autoComplete="tel" required hint="We text a code to check it." defaultValue={v("phone")} error={e("phone")} />
      <Select name="discipline" label="Discipline" options={DISCIPLINE_OPTIONS} placeholder="Choose one" required defaultValue={v("discipline") ?? ""} error={e("discipline")} />
      <NewPassword state={state} />
      <Consent state={state} />
      <SubmitButton pendingLabel="Creating your account…" className="w-full">
        Create engineer account
      </SubmitButton>
    </form>
  );
}

/** A05 employer sign-up. Works without JavaScript. */
export function RegisterEmployerForm() {
  const [state, action] = useActionState(registerEmployerAction, idleForm());
  const v = (n: string) => state.values[n];
  const e = (n: string) => formError(state, n);
  return (
    <form action={action} noValidate className="relative grid gap-5">
      <FocusOnError state={state} />
      <FormErrors state={state} />
      <Honeypot />
      <Field name="contactName" label="Your full name" autoComplete="name" required maxLength={80} defaultValue={v("contactName")} error={e("contactName")} />
      <Field
        name="email"
        label="Work email address"
        type="email"
        autoComplete="email"
        required
        maxLength={254}
        defaultValue={v("email")}
        error={e("email")}
      />
      <Field name="phone" label="Phone number" type="tel" autoComplete="tel" required defaultValue={v("phone")} error={e("phone")} />
      <Field name="companyName" label="Company name" autoComplete="organization" required maxLength={120} defaultValue={v("companyName")} error={e("companyName")} />
      <Field
        name="registrationNumber"
        label="Registration number"
        hint="As on your certificate of incorporation. We use it to verify the company."
        autoComplete="off"
        required
        maxLength={40}
        defaultValue={v("registrationNumber")}
        error={e("registrationNumber")}
      />
      <NewPassword state={state} />
      <Consent state={state} />
      <SubmitButton pendingLabel="Creating your account…" className="w-full">
        Create employer account
      </SubmitButton>
    </form>
  );
}

/** A06 after a social sign-in: choose a role and accept the terms. */
export function CompleteForm() {
  const [state, action] = useActionState(completeAction, idleForm());
  return (
    <form action={action} noValidate className="grid gap-5">
      <FocusOnError state={state} />
      <FormErrors state={state} />
      <Radio
        name="role"
        legend="How will you use Engineers Co?"
        required
        defaultValue={state.values.role}
        error={formError(state, "role")}
        options={[
          ["engineer", "I am an engineer looking for work"],
          ["employer", "I am hiring for a company"],
        ]}
      />
      <Consent state={state} />
      <SubmitButton pendingLabel="Saving…" className="w-full">
        Continue
      </SubmitButton>
    </form>
  );
}
