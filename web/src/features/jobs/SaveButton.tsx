import Link from "next/link";
import type { JobSummary } from "@/contracts/jobs";
import { buttonClasses } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { cx } from "@/lib/cx";
import { href } from "@/lib/routes";

type Props = {
  job: Pick<JobSummary, "id" | "slug" | "saved">;
  signedIn: boolean;
  /** `heart`: icon over a job card (named by the card title); `button`: full-width button on the job page. */
  variant?: "heart" | "button";
};

const HEART =
  "grid h-11 w-11 place-items-center rounded-full text-white drop-shadow-[0_1px_2px_rgba(0,0,0,.45)] transition-transform active:scale-90 [&_svg]:!h-6 [&_svg]:!w-6";

/**
 * Save a job for later. Signed out, it is a link to log in that comes back to the job. Signed in it
 * shows the saved state (aria-pressed); Task 5 wires it to the toggle action.
 */
export function SaveButton({ job, signedIn, variant = "heart" }: Props) {
  const labelId = `save-${job.id}-label`;
  const heartFill = job.saved ? "[&_svg]:fill-accent [&_svg]:stroke-accent" : "[&_svg]:fill-black/25";

  if (!signedIn) {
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
        <Link href={login} aria-labelledby={`${labelId} job-${job.id}-title`} className={cx(HEART, heartFill)}>
          <Icon name="heart" />
        </Link>
      </>
    );
  }

  if (variant === "button") {
    return (
      <button type="button" aria-pressed={job.saved} className={buttonClasses("secondary", "md", cx("w-full", job.saved && heartFill))}>
        <Icon name="heart" />
        {job.saved ? "Saved" : "Save for later"}
      </button>
    );
  }
  return (
    <>
      <span id={labelId} hidden>
        Save
      </span>
      <button type="button" aria-pressed={job.saved} aria-labelledby={`${labelId} job-${job.id}-title`} className={cx(HEART, heartFill)}>
        <Icon name="heart" />
      </button>
    </>
  );
}
