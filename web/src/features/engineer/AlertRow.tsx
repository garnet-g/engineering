import Link from "next/link";
import { SubmitButton } from "@/components/forms/SubmitButton";
import { Badge } from "@/components/ui/Badge";
import { ALERT_FREQUENCIES, type Alert } from "@/contracts/alerts";
import { formatDate } from "@/lib/format";
import { href } from "@/lib/routes";
import { deleteAlertAction, toggleAlertAction } from "./actions";
import { alertDetails, alertQuery, alertTitle } from "./alerts";

/**
 * One alert in the E07 list: what it searches for, how often, whether it is on, and plain form
 * buttons (no JavaScript needed) to pause or resume and to delete it. Labels name the alert.
 */
export function AlertRow({ alert }: { alert: Alert }) {
  const title = alertTitle(alert.filters);
  const details = alertDetails(alert.filters);
  const titleId = `alert-${alert.id}-title`;
  return (
    <li className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p id={titleId} className="break-words font-semibold">
          {title}
        </p>
        {details.length > 0 && <p className="text-sm text-muted">{details.join(" · ")}</p>}
        <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
          <Badge tone={alert.active ? "success" : "muted"}>{alert.active ? "On" : "Paused"}</Badge>
          <span>
            {ALERT_FREQUENCIES[alert.frequency]} email · created {formatDate(alert.createdAt)}
          </span>
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2">
        <Link href={href("jobs.list", {}, alertQuery(alert.filters))} aria-label={`See jobs: ${title}`} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold underline underline-offset-2">
          See jobs
        </Link>
        <form action={toggleAlertAction.bind(null, alert.id)}>
          <SubmitButton variant="secondary" className="!min-h-11 px-4 text-sm" pendingLabel="Saving…">
            <span aria-hidden="true">{alert.active ? "Pause" : "Resume"}</span>
            <span className="sr-only">{`${alert.active ? "Pause" : "Resume"} alert: ${title}`}</span>
          </SubmitButton>
        </form>
        <form action={deleteAlertAction.bind(null, alert.id)}>
          <SubmitButton variant="ghost" className="px-4 text-sm text-danger" pendingLabel="Deleting…">
            <span aria-hidden="true">Delete</span>
            <span className="sr-only">{`Delete alert: ${title}`}</span>
          </SubmitButton>
        </form>
      </div>
    </li>
  );
}
