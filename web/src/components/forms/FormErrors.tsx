import type { FormState } from "@/contracts/core";
import { Icon } from "@/components/ui/Icon";

/** Form-level errors (not tied to one field) in a role="alert" box. Nothing when there are none. */
export function FormErrors({ state }: { state: FormState }) {
  if (state.formErrors.length === 0) return null;
  return (
    <div role="alert" className="flex items-start gap-3 rounded-2xl bg-danger-soft px-4 py-3 text-[15px] text-danger">
      <Icon name="alert" className="mt-0.5" />
      {state.formErrors.length === 1 ? (
        <p>{state.formErrors[0]}</p>
      ) : (
        <ul className="grid gap-1">
          {state.formErrors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
