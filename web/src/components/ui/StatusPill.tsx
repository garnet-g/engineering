import { Badge, type Tone } from "./Badge";

const STATUS_TONES: Record<string, Tone> = {
  submitted: "neutral",
  viewed: "teal",
  shortlisted: "accent",
  interview: "accent",
  hired: "success",
  rejected: "danger",
  withdrawn: "muted",
  draft: "muted",
  pending_review: "warning",
  live: "success",
  expired: "neutral",
  closed: "neutral",
  pending: "warning",
  approved: "success",
  suspended: "danger",
};

const STATUS_LABELS: Record<string, string> = { pending_review: "In review" };

export function statusLabel(status: string): string {
  const label = STATUS_LABELS[status];
  if (label) return label;
  const text = status.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Application, job, company and user statuses as a coloured pill. */
export function StatusPill({ status }: { status: string }) {
  return <Badge tone={STATUS_TONES[status] ?? "neutral"}>{statusLabel(status)}</Badge>;
}
