"use client";

import { startTransition, useActionState, useEffect, useMemo, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { Checkbox } from "@/components/forms/Checkbox";
import { Field } from "@/components/forms/Field";
import { FocusOnError } from "@/components/forms/FocusOnError";
import { FormErrors } from "@/components/forms/FormErrors";
import { Select } from "@/components/forms/Select";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { formError } from "@/contracts/core";
import { DISCIPLINES, LOCATIONS } from "@/contracts/jobs";
import { AVAILABILITY, MAX_ROWS, PROFILE_STEPS, REGISTRATION_BODIES, type Completeness, type ProfileStep } from "@/contracts/profiles";
import { UPLOAD_DONE_EVENT, UploadField } from "@/features/uploads/UploadField";
import { saveStepAction } from "./actions";
import { CompletenessMeter } from "./CompletenessMeter";
import { LIST_STEPS, rowIndexes, STEP_INFO, type RowPrefix, type StepState } from "./fields";

/** Quiet time after the last edit before a step saves itself. */
export const AUTOSAVE_MS = 1500;

type Props = { step: ProfileStep; initial: StepState & { completeness: Completeness } };

const timeFmt = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Africa/Nairobi" });

function ContinueButton({ last }: { last: boolean }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" name="then" value="next" disabled={pending} aria-busy={pending} className={buttonClasses("secondary")}>
      {last ? "Save and finish" : "Save and continue"}
    </button>
  );
}

/**
 * E03 step form. Each step saves on its own, in place: "Saved" with the time, and the completeness
 * meter updates. Steps without rows (basics, skills, preferences) also save themselves 1.5 s after
 * the last edit and when an upload finishes; list steps save with the button, so rows never shift
 * under the cursor. Works without JavaScript (a plain POST that re-renders the page).
 */
export function StepForm({ step, initial }: Props) {
  const action = useMemo(() => saveStepAction.bind(null, step), [step]);
  const [state, formAction, pending] = useActionState(action, initial);
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const autosaves = !LIST_STEPS.has(step);
  const values = state.values;
  const err = (name: string) => formError(state, name);
  const completeness = state.completeness ?? initial.completeness;
  const last = PROFILE_STEPS.indexOf(step) === PROFILE_STEPS.length - 1;
  // Rows are rebuilt from the saved values after every save (indexes can change).
  const version = state.savedAt ?? 0;

  function saveNow() {
    clearTimeout(timer.current);
    const f = form.current;
    if (!f || f.hasAttribute("data-uploading")) return;
    const fd = new FormData(f);
    fd.set("autosave", "1");
    // Not a form submit, so React does not reset the fields the user may be typing in.
    startTransition(() => formAction(fd));
  }

  function schedule() {
    if (!autosaves) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(saveNow, AUTOSAVE_MS);
  }

  useEffect(() => {
    const f = form.current;
    if (!f) return;
    const onUpload = () => (autosaves ? saveNow() : undefined);
    f.addEventListener(UPLOAD_DONE_EVENT, onUpload);
    return () => {
      f.removeEventListener(UPLOAD_DONE_EVENT, onUpload);
      clearTimeout(timer.current);
    };
    // saveNow only reads refs and the stable formAction.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autosaves]);

  const fields: Record<ProfileStep, () => ReactNode> = {
    basics: () => (
      <>
        <Field name="headline" label="Headline" required maxLength={120} hint="For example: Structural engineer, mid-rise buildings" defaultValue={values.headline} error={err("headline")} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Select name="discipline" label="Discipline" required placeholder="Choose" options={Object.values(DISCIPLINES)} defaultValue={values.discipline} error={err("discipline")} />
          <Field name="subDiscipline" label="Specialism" maxLength={60} hint="For example: Structural" defaultValue={values.subDiscipline} error={err("subDiscipline")} />
          <Field name="yearsExperience" label="Years of experience" inputMode="numeric" maxLength={2} defaultValue={values.yearsExperience} error={err("yearsExperience")} />
          <Select name="location" label="Where you are based" required placeholder="Choose" options={Object.values(LOCATIONS)} defaultValue={values.location} error={err("location")} />
        </div>
        <Field name="bio" type="textarea" label="About you" maxLength={2000} hint="A few lines in your own words. Up to 2,000 characters." defaultValue={values.bio} error={err("bio")} />
      </>
    ),
    skills: () => (
      <>
        <Field name="skills" type="textarea" label="Skills" hint="Separate with commas, for example: Site supervision, Eurocode. At least three." defaultValue={values.skills} error={err("skills")} />
        <Field name="software" type="textarea" label="Software" hint="Separate with commas, for example: ETABS, AutoCAD" defaultValue={values.software} error={err("software")} />
      </>
    ),
    preferences: () => (
      <>
        <Select name="availability" label="When can you start?" required placeholder="Choose" options={AVAILABILITY} defaultValue={values.availability} error={err("availability")} />
        <Field
          name="expectedSalary"
          label="Expected monthly salary (KES)"
          inputMode="numeric"
          maxLength={9}
          hint="Numbers only. Hidden from your public profile unless you show it in privacy settings."
          defaultValue={values.expectedSalary}
          error={err("expectedSalary")}
        />
        <UploadField
          kind="cv"
          name="cvKey"
          label="Your CV"
          defaultFile={values.cvKey ? { key: values.cvKey, name: values.cvName || "Your CV" } : null}
          error={err("cvKey")}
          hint="PDF, up to 10 MB. Only you and employers you apply to can open it."
        />
      </>
    ),
    experience: () => (
      <Rows prefix="experiences" values={values} version={version} noun="Job">
        {(i) => (
          <>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field name={`experiences.${i}.title`} id={`f-exp-${i}-title`} label="Job title" maxLength={100} defaultValue={values[`experiences.${i}.title`]} error={err(`experiences.${i}.title`)} />
              <Field name={`experiences.${i}.employer`} id={`f-exp-${i}-employer`} label="Employer" maxLength={100} defaultValue={values[`experiences.${i}.employer`]} error={err(`experiences.${i}.employer`)} />
              <Field name={`experiences.${i}.start`} id={`f-exp-${i}-start`} label="Started" type="month" placeholder="2021-03" defaultValue={values[`experiences.${i}.start`]} error={err(`experiences.${i}.start`)} />
              <Field name={`experiences.${i}.end`} id={`f-exp-${i}-end`} label="Left" type="month" placeholder="2023-08" hint="Empty if you work here now." defaultValue={values[`experiences.${i}.end`]} error={err(`experiences.${i}.end`)} />
            </div>
            <Field name={`experiences.${i}.location`} id={`f-exp-${i}-location`} label="Location" maxLength={60} defaultValue={values[`experiences.${i}.location`]} error={err(`experiences.${i}.location`)} />
            <Field name={`experiences.${i}.summary`} id={`f-exp-${i}-summary`} type="textarea" label="What you did" maxLength={1000} defaultValue={values[`experiences.${i}.summary`]} error={err(`experiences.${i}.summary`)} />
          </>
        )}
      </Rows>
    ),
    education: () => (
      <Rows prefix="education" values={values} version={version} noun="Qualification">
        {(i) => (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field name={`education.${i}.institution`} id={`f-edu-${i}-institution`} label="School or university" maxLength={120} defaultValue={values[`education.${i}.institution`]} error={err(`education.${i}.institution`)} />
            <Field name={`education.${i}.qualification`} id={`f-edu-${i}-qualification`} label="Qualification" hint="For example: BSc, Diploma" maxLength={80} defaultValue={values[`education.${i}.qualification`]} error={err(`education.${i}.qualification`)} />
            <Field name={`education.${i}.field`} id={`f-edu-${i}-field`} label="Subject" maxLength={80} defaultValue={values[`education.${i}.field`]} error={err(`education.${i}.field`)} />
            <Field name={`education.${i}.year`} id={`f-edu-${i}-year`} label="Year finished" inputMode="numeric" maxLength={4} defaultValue={values[`education.${i}.year`]} error={err(`education.${i}.year`)} />
          </div>
        )}
      </Rows>
    ),
    certifications: () => (
      <>
        <fieldset className="grid gap-5 rounded-card border border-line p-4 sm:p-5">
          <legend className="px-1 font-semibold">Professional registration</legend>
          <div className="grid gap-5 sm:grid-cols-2">
            <Select
              name="registration.body"
              id="f-reg-body"
              label="Registered with"
              placeholder="Not registered"
              options={Object.entries(REGISTRATION_BODIES)}
              defaultValue={values["registration.body"]}
              error={err("registration.body")}
            />
            <Field name="registration.number" id="f-reg-number" label="Registration number" maxLength={30} defaultValue={values["registration.number"]} error={err("registration.number")} />
          </div>
          {values["registration.verified"] === "1" && (
            <p className="flex items-center gap-1.5 text-sm text-success">
              <Icon name="shield" className="!h-4 !w-4" />
              Checked by Engineers Co
            </p>
          )}
        </fieldset>
        <Rows prefix="certifications" values={values} version={version} noun="Certificate">
          {(i) => (
            <>
              <div className="grid gap-5 sm:grid-cols-[1fr_1fr_140px]">
                <Field name={`certifications.${i}.name`} id={`f-cert-${i}-name`} label="Certificate" maxLength={120} defaultValue={values[`certifications.${i}.name`]} error={err(`certifications.${i}.name`)} />
                <Field name={`certifications.${i}.issuer`} id={`f-cert-${i}-issuer`} label="Issued by" maxLength={120} defaultValue={values[`certifications.${i}.issuer`]} error={err(`certifications.${i}.issuer`)} />
                <Field name={`certifications.${i}.year`} id={`f-cert-${i}-year`} label="Year" inputMode="numeric" maxLength={4} defaultValue={values[`certifications.${i}.year`]} error={err(`certifications.${i}.year`)} />
              </div>
              <UploadField
                kind="certificate"
                name={`certifications.${i}.fileKey`}
                label="Certificate file"
                hint="PDF, PNG, JPG or WebP, up to 10 MB. Save to keep it."
                defaultFile={values[`certifications.${i}.fileKey`] ? { key: values[`certifications.${i}.fileKey`]!, name: values[`certifications.${i}.fileName`] || "Certificate" } : null}
                error={err(`certifications.${i}.fileKey`)}
              />
              {values[`certifications.${i}.verified`] === "1" && <p className="text-sm text-success">Checked by Engineers Co</p>}
            </>
          )}
        </Rows>
      </>
    ),
    portfolio: () => (
      <Rows prefix="portfolio" values={values} version={version} noun="Project">
        {(i) => (
          <>
            <Field name={`portfolio.${i}.title`} id={`f-port-${i}-title`} label="Project" maxLength={100} defaultValue={values[`portfolio.${i}.title`]} error={err(`portfolio.${i}.title`)} />
            <Field name={`portfolio.${i}.description`} id={`f-port-${i}-description`} type="textarea" label="What you did" maxLength={500} defaultValue={values[`portfolio.${i}.description`]} error={err(`portfolio.${i}.description`)} />
            <Field name={`portfolio.${i}.url`} id={`f-port-${i}-url`} label="Link" type="url" inputMode="url" placeholder="https://" maxLength={300} defaultValue={values[`portfolio.${i}.url`]} error={err(`portfolio.${i}.url`)} />
          </>
        )}
      </Rows>
    ),
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
      <form ref={form} action={formAction} onInput={schedule} noValidate className="grid gap-5 rounded-card border border-line bg-white p-4 sm:p-6">
        {state.values.autosave !== "1" && <FocusOnError state={state} />}
        <div>
          <h2 className="text-xl font-bold">{STEP_INFO[step].title}</h2>
          <p className="mt-1 text-[15px] text-muted">{STEP_INFO[step].intro}</p>
        </div>
        <FormErrors state={state} />
        {fields[step]()}
        <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <SubmitButton pendingLabel="Saving…">Save</SubmitButton>
          <ContinueButton last={last} />
          <p role="status" className="flex min-h-11 items-center gap-1.5 text-sm" data-save-state={pending ? "saving" : state.status}>
            {pending ? (
              "Saving…"
            ) : state.status === "ok" && state.savedAt ? (
              <>
                <Icon name="check" className="text-success" />
                <span>
                  Saved <span className="text-muted">at {timeFmt.format(state.savedAt)}</span>
                </span>
              </>
            ) : state.status === "error" ? (
              <span className="text-danger">Not saved. Check the highlighted fields.</span>
            ) : null}
          </p>
        </div>
      </form>
      <aside className="grid gap-4 lg:sticky lg:top-24">
        <CompletenessMeter completeness={completeness} />
      </aside>
    </div>
  );
}

/** The rows of a list step plus one blank row to add another; existing rows can be removed. */
function Rows({ prefix, values, version, noun, children }: { prefix: RowPrefix; values: Record<string, string>; version: number; noun: string; children: (i: number) => ReactNode }) {
  const existing = rowIndexes(values, prefix);
  const blank = existing.length < MAX_ROWS ? (existing.at(-1) ?? -1) + 1 : null;
  return (
    <div className="grid gap-4">
      {existing.map((i, n) => (
        <fieldset key={`${version}-${i}`} className="grid gap-5 rounded-card border border-line p-4 sm:p-5">
          <legend className="px-1 font-semibold">
            {noun} {n + 1}
          </legend>
          {children(i)}
          <Checkbox name={`${prefix}.${i}.remove`} id={`f-${prefix}-${i}-remove`} label={`Remove this ${noun.toLowerCase()} when I save`} />
        </fieldset>
      ))}
      {blank !== null && (
        <fieldset key={`${version}-${blank}`} className="grid gap-5 rounded-card border border-dashed border-line bg-sand/40 p-4 sm:p-5">
          <legend className="flex items-center gap-1.5 px-1 font-semibold">
            <Icon name="plus" className="!h-4 !w-4" />
            Add {existing.length ? "another" : "a"} {noun.toLowerCase()}
          </legend>
          {children(blank)}
        </fieldset>
      )}
    </div>
  );
}
