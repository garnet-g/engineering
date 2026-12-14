"use client";

import { useActionState, useEffect, useMemo, useRef } from "react";
import { Field } from "@/components/forms/Field";
import { FocusOnError } from "@/components/forms/FocusOnError";
import { FormErrors } from "@/components/forms/FormErrors";
import { Radio } from "@/components/forms/Radio";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { MAX_ANSWER, MAX_COVER_LETTER } from "@/contracts/applications";
import { formError, type FormState } from "@/contracts/core";
import type { JobQuestion } from "@/contracts/jobs";
import { UPLOAD_DONE_EVENT, UploadField } from "@/features/uploads/UploadField";
import { applyAction } from "./actions";

type Props = {
  slug: string;
  questions: JobQuestion[];
  /** The CV on the applicant's profile, if any (name only). */
  profileCv: { name: string } | null;
  initial: FormState;
};

/**
 * P04 apply form: which CV (profile, a new upload, or none), cover letter, the job's questions.
 * Works without JavaScript. Finishing an upload picks "upload a different CV" for you.
 */
export function ApplyForm({ slug, questions, profileCv, initial }: Props) {
  const action = useMemo(() => applyAction.bind(null, slug), [slug]);
  const [state, formAction] = useActionState(action, initial);
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const f = form.current;
    if (!f) return;
    const pick = (e: Event) => {
      const key = (e as CustomEvent<{ key: string }>).detail?.key;
      const radio = f.querySelector<HTMLInputElement>(`input[name="cv"][value="${key ? "upload" : profileCv ? "profile" : "none"}"]`);
      if (radio) radio.checked = true;
    };
    f.addEventListener(UPLOAD_DONE_EVENT, pick);
    return () => f.removeEventListener(UPLOAD_DONE_EVENT, pick);
  }, [profileCv]);

  const options: [string, string][] = [
    ...(profileCv ? [["profile", `Use the CV on my profile (${profileCv.name})`] as [string, string]] : []),
    ["upload", "Upload a different CV"],
    ["none", "Send without a CV"],
  ];
  const chosen = state.values.cv || (profileCv ? "profile" : "upload");

  return (
    <form ref={form} action={formAction} noValidate className="grid gap-6">
      <FocusOnError state={state} />
      <FormErrors state={state} />
      <Radio name="cv" legend="Which CV should we send?" options={options} defaultValue={chosen} error={formError(state, "cv")} />
      <UploadField kind="cv" name="cvKey" label="Upload a CV" hint="PDF, up to 10 MB. Only this employer can open it." error={formError(state, "cvKey")} />
      <Field
        name="coverLetter"
        type="textarea"
        label="Cover letter"
        maxLength={MAX_COVER_LETTER}
        hint={`Optional. Why this role, and what you would bring. Up to ${MAX_COVER_LETTER.toLocaleString("en")} characters.`}
        defaultValue={state.values.coverLetter}
        error={formError(state, "coverLetter")}
        className="min-h-[180px]"
      />
      {questions.length > 0 && (
        <fieldset className="grid gap-5">
          <legend className="mb-1 text-lg font-bold">Questions from the employer</legend>
          {questions.map((q) => (
            <Field
              key={q.id}
              name={`answers.${q.id}`}
              id={`f-answer-${q.id}`}
              type="textarea"
              label={q.label}
              required={q.required}
              maxLength={MAX_ANSWER}
              defaultValue={state.values[`answers.${q.id}`]}
              error={formError(state, `answers.${q.id}`)}
            />
          ))}
        </fieldset>
      )}
      <div className="border-t border-line pt-5">
        <SubmitButton pendingLabel="Sending…" className="w-full sm:w-auto">
          Send application
        </SubmitButton>
        <p className="mt-3 text-sm text-muted">The employer sees your full profile, your CV and what you write here. Never pay to apply for a job.</p>
      </div>
    </form>
  );
}
