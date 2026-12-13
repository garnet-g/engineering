import { describedBy, Help } from "./Help";
import type { Option } from "./Select";

type Props = {
  name: string;
  legend: string;
  options: readonly Option[];
  defaultValue?: string;
  hint?: string;
  error?: string;
  required?: boolean;
  disabled?: boolean;
  /** Lay options out in a row from sm up. */
  inline?: boolean;
};

/** Radio group in a fieldset; every option is described by the group's hint and error. */
export function Radio({ name, legend, options, defaultValue, hint, error, required, disabled, inline }: Props) {
  const id = `f-${name}`;
  const a11y = describedBy(id, hint, error);
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1 text-sm font-semibold">
        {legend}
        {required && <span className="font-normal text-muted"> (required)</span>}
      </legend>
      <div className={inline ? "flex flex-col sm:flex-row sm:flex-wrap sm:gap-x-6" : "grid"}>
        {options.map((o) => {
          const [value, text] = typeof o === "string" ? [o, o] : o;
          const optId = `${id}-${value}`;
          return (
            <label key={value} htmlFor={optId} className="flex min-h-11 cursor-pointer items-center gap-3 text-[15px] has-[:disabled]:cursor-not-allowed has-[:disabled]:text-muted">
              <input
                type="radio"
                id={optId}
                name={name}
                value={value}
                defaultChecked={defaultValue === value}
                required={required}
                className="h-5 w-5 shrink-0 cursor-pointer accent-teal disabled:cursor-not-allowed"
                {...a11y}
              />
              <span>{text}</span>
            </label>
          );
        })}
      </div>
      <Help id={id} hint={hint} error={error} />
    </fieldset>
  );
}
