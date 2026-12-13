import type { InputHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cx } from "@/lib/cx";
import { describedBy, Help, INPUT, LABEL, RequiredMark } from "./Help";

type Common = { name: string; label: string; hint?: string; error?: string; id?: string };
type InputProps = Common & Omit<InputHTMLAttributes<HTMLInputElement>, "name" | "id">;
type TextareaProps = Common & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "name" | "id"> & { type: "textarea" };

/** Labelled input or textarea. The hint and error are linked with aria-describedby; an error sets aria-invalid. */
export function Field(props: InputProps | TextareaProps) {
  const { name, label, hint, error, id = `f-${name}`, className, type, ...rest } = props;
  const a11y = describedBy(id, hint, error);
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
        {rest.required && <RequiredMark />}
      </label>
      {type === "textarea" ? (
        <textarea
          id={id}
          name={name}
          className={cx(INPUT, "min-h-[120px] py-3", className)}
          {...a11y}
          {...(rest as TextareaHTMLAttributes<HTMLTextAreaElement>)}
        />
      ) : (
        <input id={id} name={name} type={type ?? "text"} className={cx(INPUT, className)} {...a11y} {...(rest as InputHTMLAttributes<HTMLInputElement>)} />
      )}
      <Help id={id} hint={hint} error={error} />
    </div>
  );
}
