import type { InputHTMLAttributes } from "react";
import { describedBy, Help } from "./Help";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "id" | "type"> & {
  name: string;
  label: string;
  hint?: string;
  error?: string;
  id?: string;
};

/** A checkbox with its label as a 44px row; hint and error indented under the label. */
export function Checkbox({ name, label, hint, error, id = `f-${name}`, value = "1", ...rest }: Props) {
  return (
    <div>
      <label htmlFor={id} className="flex min-h-11 cursor-pointer items-start gap-3 pt-2.5 text-[15px] has-[:disabled]:cursor-not-allowed has-[:disabled]:text-muted">
        <input
          type="checkbox"
          id={id}
          name={name}
          value={value}
          className="mt-0.5 h-5 w-5 shrink-0 cursor-pointer rounded border-line accent-teal disabled:cursor-not-allowed"
          {...describedBy(id, hint, error)}
          {...rest}
        />
        <span>{label}</span>
      </label>
      <div className="pl-8">
        <Help id={id} hint={hint} error={error} />
      </div>
    </div>
  );
}
