"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClasses } from "@/components/ui/Button";

/** Seconds between two sends; the server enforces the same (lib/auth/cooldown). */
export const COOLDOWN_S = 60;

/**
 * Submit button for "send another link / code". While `cooling`, it is disabled and counts down
 * from 60 s; remount it (a new `key`) to start again after a send. The count follows a deadline, so
 * a throttled background tab still ends on time. Without JavaScript it is a plain button and the
 * server's own cooldown answers early presses.
 */
export function ResendCountdown({ cooling = false, children }: { cooling?: boolean; children: ReactNode }) {
  const [deadline] = useState(() => (cooling ? Date.now() + COOLDOWN_S * 1000 : 0));
  const [left, setLeft] = useState(cooling ? COOLDOWN_S : 0);
  const { pending } = useFormStatus();
  useEffect(() => {
    if (!deadline) return;
    const id = setInterval(() => {
      const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setLeft(s);
      if (s === 0) clearInterval(id);
    }, 1000);
    return () => clearInterval(id);
  }, [deadline]);
  const waiting = left > 0;
  return (
    <button type="submit" data-cooldown={COOLDOWN_S} disabled={waiting || pending} aria-busy={pending} className={buttonClasses("secondary")}>
      {waiting ? `Send again in ${left} s` : children}
    </button>
  );
}
