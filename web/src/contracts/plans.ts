import type { Money } from "@/contracts/core";

export type PlanCode = "free" | "premium" | "pay_per_post" | "growth" | "scale";

/**
 * What a plan unlocks. Pages and actions check these, never plan codes, so the business can change
 * the plan table without touching code.
 */
export type Capability = "can_feature_jobs" | "can_message_candidates" | "can_search_candidates" | "sms_alerts" | "profile_boost";

/**
 * A plan as shown on the pricing page (base spec 5.7; prices and limits are display values). `period`
 * is what the price is per: a month, a job post, or null for free. This app never takes money:
 * every upgrade links to the billing service's checkout.
 */
export type Plan = {
  code: PlanCode;
  name: string;
  audience: "engineer" | "employer";
  price: Money;
  period: "month" | "job" | null;
  features: string[];
  capabilities: Capability[];
};

export const PLAN_CODES: readonly PlanCode[] = ["free", "premium", "pay_per_post", "growth", "scale"];

export function isPlanCode(v: unknown): v is PlanCode {
  return typeof v === "string" && (PLAN_CODES as readonly string[]).includes(v);
}

/** True when the capability list holds `cap` (pass `user.company?.capabilities` or a plan's). */
export function hasCapability(capabilities: readonly string[] | null | undefined, cap: Capability): boolean {
  return !!capabilities && capabilities.includes(cap);
}
