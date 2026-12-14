"use client";

import { useActionState } from "react";
import { Field } from "@/components/forms/Field";
import { FormErrors } from "@/components/forms/FormErrors";
import { Select } from "@/components/forms/Select";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Icon } from "@/components/ui/Icon";
import { formError, idleForm } from "@/contracts/core";
import { CONTACT_TOPICS, type ContactTopic } from "@/contracts/site";
import { contactAction } from "./actions";
import { HONEYPOT } from "@/contracts/site";

type Props = {
  topic: ContactTopic;
  /** A validated job slug and its title, when reporting a listing. */
  job: { slug: string; label: string } | null;
};

const TOPIC_OPTIONS = Object.entries(CONTACT_TOPICS) as [ContactTopic, string][];

/** The contact form. Works without JavaScript (a plain POST to the action). */
export function ContactForm({ topic, job }: Props) {
  const [state, action] = useActionState(contactAction, idleForm({ topic }));
  const v = (name: string) => state.values[name];

  if (state.status === "ok") {
    return (
      <div role="status" className="flex items-start gap-3 rounded-card border border-line bg-white p-6">
        <Icon name="check" className="mt-0.5 text-success" />
        <p>{state.message}</p>
      </div>
    );
  }

  return (
    <form action={action} noValidate className="grid gap-5 rounded-card border border-line bg-white p-5 sm:p-8">
      <FormErrors state={state} />
      {/* Honeypot: off screen, out of the tab order and hidden from assistive tech. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="f-company-url-confirm">Leave this empty</label>
        <input id="f-company-url-confirm" type="text" name={HONEYPOT} tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>
      <Select name="topic" label="Topic" options={TOPIC_OPTIONS} defaultValue={v("topic") ?? topic} />
      {job && (
        <p className="rounded-btn bg-sand px-4 py-3 text-sm">
          You are reporting <b className="font-semibold">{job.label}</b>. Tell us what looks wrong.
          <input type="hidden" name="job" value={job.slug} />
        </p>
      )}
      <Field name="name" label="Your name" required autoComplete="name" maxLength={80} defaultValue={v("name")} error={formError(state, "name")} />
      <Field
        name="email"
        label="Email address"
        type="email"
        required
        autoComplete="email"
        hint="We reply to this address."
        defaultValue={v("email")}
        error={formError(state, "email")}
      />
      <Field
        name="message"
        label="Message"
        type="textarea"
        required
        maxLength={2000}
        rows={6}
        defaultValue={v("message")}
        error={formError(state, "message")}
      />
      <div>
        <SubmitButton pendingLabel="Sending…">Send message</SubmitButton>
      </div>
    </form>
  );
}
