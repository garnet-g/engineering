import { describe, expect, it } from "vitest";
import { formatDate, formatDateTime, formatMoney, formatMoneyRange, initials, timeAgo } from "./format";

const kes = (amount: number) => ({ amount, currency: "KES" });
const NOW = new Date("2026-12-12T12:00:00Z");
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString();
const S = 1000, M = 60 * S, H = 60 * M, D = 24 * H;

describe("formatMoney", () => {
  it("full", () => {
    expect(formatMoney(kes(280000))).toBe("KES 280,000");
    expect(formatMoney({ amount: 1200, currency: "USD" })).toBe("USD 1,200");
  });
  it("compact", () => {
    const c = { compact: true };
    expect(formatMoney(kes(280000), c)).toBe("KES 280k");
    expect(formatMoney(kes(1_000_000), c)).toBe("KES 1m");
    expect(formatMoney(kes(999_999), c)).toBe("KES 1m");
    expect(formatMoney(kes(1_500_000), c)).toBe("KES 1.5m");
    expect(formatMoney(kes(72_500), c)).toBe("KES 72.5k");
    expect(formatMoney(kes(900), c)).toBe("KES 900");
  });
});

describe("formatMoneyRange", () => {
  it("shares one currency prefix", () => {
    expect(formatMoneyRange(kes(280000), kes(380000))).toBe("KES 280k – 380k");
    expect(formatMoneyRange({ amount: 1200, currency: "USD" }, { amount: 1500, currency: "USD" })).toBe("USD 1.2k – 1.5k");
  });
  it("handles open ends", () => {
    expect(formatMoneyRange(kes(280000), null)).toBe("From KES 280k");
    expect(formatMoneyRange(null, kes(380000))).toBe("Up to KES 380k");
    expect(formatMoneyRange(null, null)).toBe("");
  });
});

describe("formatDate", () => {
  it("renders in Africa/Nairobi", () => {
    expect(formatDate("2026-12-12T21:30:00Z")).toBe("13 Dec 2026");
    expect(formatDate("2026-12-01T21:30:00Z")).toBe("02 Dec 2026");
    expect(formatDate("2026-12-12T21:30:00Z", "long")).toBe("13 December 2026");
  });
  it("reads an offset-less time as UTC", () => {
    expect(formatDate("2026-12-12T21:30:00")).toBe("13 Dec 2026");
    expect(formatDate("2026-12-12T21:30:00+03:00")).toBe("12 Dec 2026");
  });
  it("tolerates garbage", () => {
    expect(formatDate("not a date")).toBe("");
  });
});

describe("timeAgo", () => {
  it.each([
    [0, "just now"], [59 * S, "just now"], [5 * M, "5m ago"], [4 * H, "4h ago"], [23 * H + 59 * M, "23h ago"],
    [D, "1 day ago"], [2 * D, "2 days ago"], [6 * D, "6 days ago"], [7 * D, "1 week ago"], [21 * D, "3 weeks ago"],
    [60 * D, "2 months ago"], [800 * D, "2 years ago"],
  ])("%i ms", (delta, expected) => {
    expect(timeAgo(ago(delta), NOW)).toBe(expected);
  });
  it("reads an offset-less time as UTC", () => {
    expect(timeAgo("2026-12-12T08:00:00", NOW)).toBe("4h ago");
    expect(timeAgo("2026-12-12T08:00:00", NOW)).toBe(timeAgo("2026-12-12T08:00:00Z", NOW));
  });
  it("treats future times as just now", () => {
    expect(timeAgo(ago(-2 * H), NOW)).toBe("just now");
  });
});

describe("initials", () => {
  it("takes first and last word", () => {
    expect(initials("Wanjiru Kamau")).toBe("WK");
    expect(initials("akinyi")).toBe("A");
    expect(initials("Mary Wanjiru Otieno")).toBe("MO");
  });
  it("falls back to a question mark", () => {
    expect(initials("")).toBe("?");
    expect(initials("   ")).toBe("?");
  });
});

describe("formatDateTime", () => {
  it("shows the weekday, date and 24-hour time in Nairobi", () => {
    expect(formatDateTime("2026-12-17T07:00:00Z")).toBe("Thu 17 Dec 2026, 10:00");
    expect(formatDateTime("2026-12-31T21:30:00Z")).toBe("Fri 01 Jan 2027, 00:30");
  });
  it("invalid input gives an empty string", () => {
    expect(formatDateTime("nope")).toBe("");
  });
});
