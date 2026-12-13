import { Icon } from "@/components/ui/Icon";

/** aria-describedby / aria-invalid for a control with an optional hint and error. */
export function describedBy(id: string, hint?: string, error?: string) {
  const ids = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return {
    ...(ids ? { "aria-describedby": ids } : {}),
    ...(error ? { "aria-invalid": true as const } : {}),
  };
}

/** The hint and error lines under a control; ids match describedBy(). */
export function Help({ id, hint, error }: { id: string; hint?: string; error?: string }) {
  return (
    <>
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-[13px] text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-1.5 flex items-start gap-1.5 text-[13px] font-medium text-danger">
          <Icon name="alert" className="mt-px !h-4 !w-4" />
          <span>{error}</span>
        </p>
      )}
    </>
  );
}

export const LABEL = "mb-1.5 block text-sm font-semibold";

export const INPUT =
  "block w-full min-h-12 rounded-btn border border-line bg-white px-3.5 text-base text-ink placeholder:text-muted transition-colors " +
  "hover:border-muted focus:border-teal focus:outline focus:outline-[3px] focus:outline-offset-0 focus:outline-teal " +
  "aria-[invalid=true]:border-danger disabled:cursor-not-allowed disabled:bg-sand disabled:text-muted";

export function RequiredMark() {
  return <span className="font-normal text-muted"> (required)</span>;
}
