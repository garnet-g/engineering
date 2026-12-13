"use client";

import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import type { JobSummary } from "@/contracts/jobs";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import { href } from "@/lib/routes";
import { toggleSavedAction } from "./actions";
import type { Viewer } from "./viewer";

type Props = {
  job: Pick<JobSummary, "id" | "slug" | "saved">;
  viewer: Viewer;
  /** `heart`: icon over a job card (named by the card title); `button`: full-width button on the job page. */
  variant?: "heart" | "button";
};

const HEART =
  "grid h-11 w-11 place-items-center rounded-full text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.45)] transition-transform active:scale-90 [&_svg]:!h-6 [&_svg]:!w-6";

/**
 * Save a job for later. A visitor gets a link to log in that comes back to the job. An engineer gets
 * a toggle (aria-pressed) that calls toggleSavedAction with the new state shown at once; if the
 * session ended meanwhile the action sends the browser to the login page. Other roles see nothing.
 */
export function SaveButton({ job, viewer, variant = "heart" }: Props) {
  const [saved, setSaved] = useState(job.saved);
  const [shown, setShown] = useOptimistic(saved);
  const [pending, startTransition] = useTransition();
  const [problem, setProblem] = useState<string | null>(null);
  const labelId = `save-${job.id}-label`;
  const heartFill = (on: boolean) => (on ? "[&_svg]:fill-accent [&_svg]:stroke-accent" : "[&_svg]:fill-black/25");

  if (viewer === "other") return null;

  if (viewer === "anon") {
    const login = href("auth.login", {}, { next: href("jobs.detail", { slug: job.slug }) });
    if (variant === "button") {
      return (
        <Link href={login} className={buttonClasses("secondary", "md", "w-full")}>
          <Icon name="heart" />
          Save for later
        </Link>
      );
    }
    return (
      <>
        <span id={labelId} hidden>
          Save
        </span>
        <Link href={login} aria-labelledby={`${labelId} job-${job.id}-title`} className={cx(HEART, heartFill(false))}>
          <Icon name="heart" />
        </Link>
      </>
    );
  }

  function toggle() {
    if (pending) return;
    setProblem(null);
    startTransition(async () => {
      setShown(!saved);
      let result: Awaited<ReturnType<typeof toggleSavedAction>> | undefined;
      try {
        // If the session ended, the action redirects and Next navigates to the login page.
        result = await toggleSavedAction(job.id);
      } catch {
        setProblem("Could not save the job. Check your connection and try again.");
        return;
      }
      if (result && "saved" in result) setSaved(result.saved);
      else if (result) setProblem("This job can no longer be saved.");
    });
  }

  const note = problem && (
    <span role="status" className="sr-only">
      {problem}
    </span>
  );

  if (variant === "button") {
    return (
      <>
        <button
          type="button"
          onClick={toggle}
          aria-pressed={shown}
          aria-busy={pending}
          className={buttonClasses("secondary", "md", cx("w-full", shown && heartFill(true)))}
        >
          <Icon name="heart" />
          {shown ? "Saved" : "Save for later"}
        </button>
        {problem && <p className="text-sm text-danger">{problem}</p>}
      </>
    );
  }
  return (
    <>
      <span id={labelId} hidden>
        Save
      </span>
      <button
        type="button"
        onClick={toggle}
        aria-pressed={shown}
        aria-busy={pending}
        aria-labelledby={`${labelId} job-${job.id}-title`}
        className={cx(HEART, heartFill(shown))}
      >
        <Icon name="heart" />
      </button>
      {note}
    </>
  );
}
