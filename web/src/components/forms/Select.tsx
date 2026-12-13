import type { SelectHTMLAttributes } from "react";
import { cx } from "@/lib/cx";
import { describedBy, Help, INPUT, LABEL, RequiredMark } from "./Help";

export type Option = string | readonly [value: string, label: string];

type Props = Omit<SelectHTMLAttributes<HTMLSelectElement>, "name" | "id"> & {
  name: string;
  label: string;
  options: readonly Option[];
  /** Adds a first option with an empty value. */
  placeholder?: string;
  hint?: string;
  error?: string;
  id?: string;
};

export function Select({ name, label, options, placeholder, hint, error, id = `f-${name}`, className, ...rest }: Props) {
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
        {rest.required && <RequiredMark />}
      </label>
      <select id={id} name={name} className={cx(INPUT, "select-chevron cursor-pointer appearance-none pr-10", className)} {...describedBy(id, hint, error)} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => {
          const [value, text] = typeof o === "string" ? [o, o] : o;
          return (
            <option key={value} value={value}>
              {text}
            </option>
          );
        })}
      </select>
      <Help id={id} hint={hint} error={error} />
    </div>
  );
}
