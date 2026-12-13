"use client";

import { useState, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { TONES } from "./Badge";
import { Icon, type IconName } from "./Icon";

export type ToastTone = "success" | "info" | "warning" | "error";

const STYLE: Record<ToastTone, { tone: string; icon: IconName }> = {
  success: { tone: TONES.success, icon: "check" },
  info: { tone: TONES.teal, icon: "info" },
  warning: { tone: TONES.warning, icon: "alert" },
  error: { tone: TONES.danger, icon: "alert" },
};

/** Inline flash message. Errors use role="alert"; the rest role="status". */
export function Toast({ tone = "info", children, dismissible = true }: { tone?: ToastTone; children: ReactNode; dismissible?: boolean }) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  const s = STYLE[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cx("flex items-start gap-3 rounded-2xl px-4 py-3 text-[15px]", s.tone)}>
      <Icon name={s.icon} className="mt-0.5" />
      <p className="flex-1">{children}</p>
      {dismissible && (
        <button
          type="button"
          aria-label="Dismiss"
          onClick={() => setOpen(false)}
          className="-my-2 -mr-2 grid h-11 w-11 shrink-0 place-items-center rounded-full hover:bg-white/60"
        >
          <Icon name="x" />
        </button>
      )}
    </div>
  );
}
