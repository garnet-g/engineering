"use client";

import { useActionState } from "react";
import { Checkbox } from "@/components/forms/Checkbox";
import { Field } from "@/components/forms/Field";
import { FocusOnError } from "@/components/forms/FocusOnError";
import { FormErrors } from "@/components/forms/FormErrors";
import { Radio } from "@/components/forms/Radio";
import { Select } from "@/components/forms/Select";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { ALERT_FREQUENCIES } from "@/contracts/alerts";
import { formError, type FormState } from "@/contracts/core";
import { DISCIPLINES, JOB_TYPES, LOCATIONS, MAX_QUERY, SALARY_STEPS } from "@/contracts/jobs";
import { formatMoney } from "@/lib/format";
import { createAlertAction } from "./actions";

/**
 * E07 "create an alert": the search fields (prefilled from the job search the engineer came from)
 * and how often to send. The server rebuilds the filters with parseJobFilters. Works without JavaScript.
 */
export function AlertForm({ initial }: { initial: FormState }) {
  const [state, formAction] = useActionState(createAlertAction, initial);
  const v = (name: string) => state.values[name] ?? "";
  const salary = v("salary_min");
  const salaryOptions: [string, string][] = SALARY_STEPS.map((n) => [String(n), `From ${formatMoney({ amount: n, currency: "KES" }, { compact: true })}`]);
  if (salary && !salaryOptions.some(([value]) => value === salary)) {
    salaryOptions.push([salary, `From ${formatMoney({ amount: Number(salary) || 0, currency: "KES" }, { compact: true })}`]);
  }

  return (
    // key: a new state (after an error) re-applies the echoed values to the uncontrolled fields.
    <form action={formAction} noValidate className="grid gap-4" key={JSON.stringify(state.values)}>
      <FocusOnError state={state} />
      <FormErrors state={state} />
      <Field name="q" label="Keywords" hint="Optional. For example a skill or job title." defaultValue={v("q")} maxLength={MAX_QUERY} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Select name="discipline" label="Discipline" placeholder="Any discipline" options={Object.entries(DISCIPLINES)} defaultValue={v("discipline")} />
        <Select name="location" label="Location" placeholder="Anywhere" options={Object.entries(LOCATIONS)} defaultValue={v("location")} />
        <Select name="type" label="Job type" placeholder="Any type" options={Object.entries(JOB_TYPES)} defaultValue={v("type")} />
        <Select name="salary_min" label="Monthly salary" placeholder="Any salary" options={salaryOptions} defaultValue={salary} />
      </div>
      <Checkbox name="remote" label="Remote jobs only" defaultChecked={v("remote") === "1"} />
      {v("salary_max") && <input type="hidden" name="salary_max" value={v("salary_max")} />}
      {v("posted_within") && <input type="hidden" name="posted_within" value={v("posted_within")} />}
      <Radio
        name="frequency"
        legend="Email me new jobs"
        inline
        options={Object.entries(ALERT_FREQUENCIES)}
        defaultValue={v("frequency") || "daily"}
        error={formError(state, "frequency")}
      />
      <div>
        <SubmitButton pendingLabel="Creating…">Create alert</SubmitButton>
      </div>
    </form>
  );
}
