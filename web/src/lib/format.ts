import type { ISODate, Money } from "@/contracts/core";

const ZONE = "Africa/Nairobi";

/** Parse an ISO string; one with a time but no offset is read as UTC (not server-local time). */
function parseIso(iso: string): Date {
  const naive = /[T ]\d{2}:\d{2}/.test(iso) && !/(Z|[+-]\d{2}(:?\d{2})?)$/i.test(iso.trim());
  return new Date(naive ? iso.trim().replace(" ", "T") + "Z" : iso);
}

/** 72_500 -> "72.5k", 1_500_000 -> "1.5m", 999_999 -> "1m", 900 -> "900". */
function compact(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  const trim = (n: number) => (Math.round(n * 10) / 10).toString();
  let out: string;
  if (abs >= 1_000_000) out = `${trim(abs / 1_000_000)}m`;
  else if (abs >= 1_000) {
    const k = Math.round((abs / 1_000) * 10) / 10;
    out = k >= 1_000 ? `${trim(abs / 1_000_000)}m` : `${trim(k)}k`;
  } else out = String(abs);
  return sign + out;
}

export function formatMoney(m: Money, opts: { compact?: boolean } = {}): string {
  const amount = opts.compact ? compact(m.amount) : m.amount.toLocaleString("en-US");
  return `${m.currency} ${amount}`;
}

/** "KES 280k – 380k", "From KES 280k", "Up to KES 380k", or "". */
export function formatMoneyRange(min: Money | null, max: Money | null): string {
  if (min && max) return `${formatMoney(min, { compact: true })} – ${compact(max.amount)}`;
  if (min) return `From ${formatMoney(min, { compact: true })}`;
  if (max) return `Up to ${formatMoney(max, { compact: true })}`;
  return "";
}

/** A UTC instant shown as a calendar date in Africa/Nairobi: "13 Dec 2026". Invalid input gives "". */
export function formatDate(iso: ISODate, style: "short" | "long" = "short"): string {
  const d = parseIso(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONE,
    day: "2-digit",
    month: style === "long" ? "long" : "short",
    year: "numeric",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("day")} ${get("month")} ${get("year")}`;
}

function plural(n: number, unit: string): string {
  return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
}

/** "just now", "5m ago", "4h ago", "2 days ago", "3 weeks ago", "2 months ago", "2 years ago". */
export function timeAgo(iso: ISODate, now: Date): string {
  const then = parseIso(iso).getTime();
  if (Number.isNaN(then)) return "";
  const seconds = Math.floor((now.getTime() - then) / 1000);
  if (seconds < 60) return "just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  const days = Math.floor(seconds / 86400);
  if (days < 7) return plural(days, "day");
  if (days < 30) return plural(Math.floor(days / 7), "week");
  if (days < 365) return plural(Math.floor(days / 30), "month");
  return plural(Math.floor(days / 365), "year");
}

/** First letters of the first and last words: "Wanjiru Kamau" -> "WK". Empty gives "?". */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  if (!first) return "?";
  const last = words.length > 1 ? words[words.length - 1]! : "";
  return (Array.from(first)[0]! + (last ? Array.from(last)[0]! : "")).toUpperCase();
}

/** A UTC instant as a day and time in Africa/Nairobi: "Thu 17 Dec 2026, 10:00". Invalid input gives "". */
export function formatDateTime(iso: ISODate): string {
  const d = parseIso(iso);
  if (Number.isNaN(d.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONE,
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("weekday")} ${get("day")} ${get("month")} ${get("year")}, ${get("hour")}:${get("minute")}`;
}
