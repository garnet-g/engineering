"use client";

import type { ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClasses, type ButtonVariant } from "@/components/ui/Button";

/** Submit button for a Server Action form: aria-busy and disabled while the form is pending. */
export function SubmitButton({
  children,
  variant = "primary",
  pendingLabel,
  className,
}: {
  children: ReactNode;
  variant?: ButtonVariant;
  /** Text while pending, e.g. "Saving…". Defaults to the normal label. */
  pendingLabel?: ReactNode;
  className?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" aria-busy={pending} disabled={pending} className={buttonClasses(variant, "md", className)}>
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}
