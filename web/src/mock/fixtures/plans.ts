import "server-only";
import type { Plan } from "@/contracts/plans";

/* Plans from base spec 5.7. Prices and limits are display values only; payments are the billing service's. */

const KES = (amount: number) => ({ amount, currency: "KES" });

export const PLANS: readonly Plan[] = [
  {
    code: "free",
    name: "Free",
    audience: "engineer",
    price: KES(0),
    period: null,
    features: ["Apply to jobs with your profile", "Save jobs", "Job alerts by email"],
    capabilities: [],
  },
  {
    code: "premium",
    name: "Premium",
    audience: "engineer",
    price: KES(500),
    period: "month",
    features: ["Everything in Free", "Profile boost in employer searches", "Early access to new jobs", "Job alerts by SMS"],
    capabilities: ["profile_boost", "sms_alerts"],
  },
  {
    code: "pay_per_post",
    name: "Pay per post",
    audience: "employer",
    price: KES(3000),
    period: "job",
    features: ["One live job for 30 days", "Applicant pipeline"],
    capabilities: [],
  },
  {
    code: "growth",
    name: "Growth",
    audience: "employer",
    price: KES(12_000),
    period: "month",
    features: ["Up to 5 live jobs", "Applicant pipeline", "Featured listings", "Message candidates"],
    capabilities: ["can_feature_jobs", "can_message_candidates"],
  },
  {
    code: "scale",
    name: "Scale",
    audience: "employer",
    price: KES(30_000),
    period: "month",
    features: ["Unlimited live jobs", "Applicant pipeline", "Featured listings", "Message candidates", "CV database search", "Team of up to 10"],
    capabilities: ["can_feature_jobs", "can_message_candidates", "can_search_candidates"],
  },
];
