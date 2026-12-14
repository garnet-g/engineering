import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";

export type Step = { key: string; label: string; href?: string };

/** Progress through a multi-step form. Steps before `current` are done and link back when they have an href. */
export function Stepper({ steps, current, label = "Progress" }: { steps: Step[]; current: string; label?: string }) {
  const at = Math.max(0, steps.findIndex((s) => s.key === current));
  return (
    <nav aria-label={label} className="min-w-0 max-w-full">
      <ol className="no-scrollbar relative flex gap-2 overflow-x-auto pb-1 text-sm">
        {steps.map((s, i) => {
          const state = i < at ? "done" : i === at ? "current" : "todo";
          const inner = (
            <>
              <span
                className={cx(
                  "grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-bold",
                  state === "done" && "border-success bg-success text-white",
                  state === "current" && "border-ink bg-ink text-white",
                  state === "todo" && "border-line bg-white text-muted",
                )}
              >
                {state === "done" ? (
                  <>
                    <Icon name="check" className="!h-4 !w-4" />
                    <span className="sr-only">Done: </span>
                  </>
                ) : (
                  i + 1
                )}
              </span>
              {s.label}
            </>
          );
          return (
            <li
              key={s.key}
              aria-current={state === "current" ? "step" : undefined}
              className={cx(
                "flex shrink-0 items-center gap-2",
                i > 0 && "before:h-px before:w-5 before:bg-line before:content-['']",
                state === "current" && "font-semibold",
                state === "todo" && "text-muted",
              )}
            >
              {s.href && state !== "current" ? (
                <Link href={s.href} className="inline-flex min-h-11 items-center gap-2 rounded-btn hover:underline">
                  {inner}
                </Link>
              ) : (
                <span className="inline-flex min-h-11 items-center gap-2">{inner}</span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
