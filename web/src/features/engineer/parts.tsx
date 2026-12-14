import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/components/ui/Icon";
import { INTERVIEW_MODES, type Interview, type ThreadSummary } from "@/contracts/messaging";
import { formatDateTime, timeAgo } from "@/lib/format";
import { href } from "@/lib/routes";

/** A white card section with an h2 and an optional link beside it. */
export function Card({ id, title, link, children }: { id: string; title: string; link?: { label: string; href: string }; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-card border border-line bg-white p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id={id} className="text-lg font-bold">
          {title}
        </h2>
        {link && (
          <Link href={link.href} className="inline-flex min-h-11 items-center text-sm font-semibold underline underline-offset-2 hover:text-accent-dark">
            {link.label}
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}

/** A green confirmation after an action (role="status"). */
export function Flash({ text }: { text: string }) {
  return (
    <p role="status" className="mb-5 flex items-center gap-2 rounded-2xl bg-success-soft px-4 py-3 text-[15px] text-success">
      <Icon name="check" />
      {text}
    </p>
  );
}

/** A meeting link is shown as a link only when it is http(s); anything else is plain text. */
function place(i: Interview): ReactNode {
  if (!i.linkOrPlace) return "Place to be confirmed";
  if (/^https?:\/\//i.test(i.linkOrPlace)) {
    return (
      <a href={i.linkOrPlace} rel="noopener noreferrer" target="_blank" className="break-all underline underline-offset-2">
        {i.linkOrPlace}
      </a>
    );
  }
  return i.linkOrPlace;
}

/** One interview: when, how, where, and for which job. */
export function InterviewSummary({ interview, linkToApplication = true }: { interview: Interview; linkToApplication?: boolean }) {
  return (
    <div className="flex gap-3">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-teal-soft text-teal" aria-hidden="true">
        <Icon name="clock" />
      </span>
      <div className="min-w-0 text-[15px]">
        <p className="font-semibold">
          <time dateTime={interview.scheduledAt}>{formatDateTime(interview.scheduledAt)}</time>
        </p>
        <p className="text-sm">
          {INTERVIEW_MODES[interview.mode]} · {place(interview)}
        </p>
        <p className="text-sm text-muted">
          {linkToApplication ? (
            <Link href={href("jobs.my_application", { id: interview.applicationId })} className="underline underline-offset-2 hover:text-ink">
              {interview.job.title}
            </Link>
          ) : (
            interview.job.title
          )}{" "}
          at {interview.job.company.name}
          {interview.status === "proposed" && " · waiting for your answer"}
        </p>
      </div>
    </div>
  );
}

/** One conversation: who, about what, the last message and how many are unread. */
export function ThreadLine({ thread, now }: { thread: ThreadSummary; now: Date }) {
  return (
    <Link href={href("messaging.thread", { id: thread.id })} className="flex gap-3 rounded-2xl p-2 -mx-2 hover:bg-sand">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sand text-ink" aria-hidden="true">
        <Icon name="msg" />
      </span>
      <span className="min-w-0 flex-1 text-[15px]">
        <span className="flex items-baseline justify-between gap-2">
          <span className="font-semibold">{thread.with}</span>
          <time dateTime={thread.lastAt} className="shrink-0 text-xs text-muted">
            {timeAgo(thread.lastAt, now)}
          </time>
        </span>
        {thread.job && <span className="block text-sm text-muted">{thread.job.title}</span>}
        <span className="line-clamp-2 block text-sm">{thread.lastMessage}</span>
        {thread.unread > 0 && <span className="mt-1 block text-xs font-semibold text-accent-dark">{thread.unread === 1 ? "1 unread message" : `${thread.unread} unread messages`}</span>}
      </span>
    </Link>
  );
}
