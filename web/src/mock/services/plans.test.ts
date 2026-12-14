// @vitest-environment node
import { describe, expect, it } from "vitest";
import { createMockServices } from "@/mock";

const svc = () => createMockServices({ flags: new Set(), now: () => new Date() }).plans;

describe("MockPlanService.plans", () => {
  it("has the base spec 5.7 table", async () => {
    const plans = await svc().plans();
    expect(plans.map((p) => [p.code, p.audience, p.price.amount, p.price.currency, p.period])).toEqual([
      ["free", "engineer", 0, "KES", null],
      ["premium", "engineer", 500, "KES", "month"],
      ["pay_per_post", "employer", 3000, "KES", "job"],
      ["growth", "employer", 12000, "KES", "month"],
      ["scale", "employer", 30000, "KES", "month"],
    ]);
  });

  it("grants the capabilities named in the brief", async () => {
    const caps = Object.fromEntries((await svc().plans()).map((p) => [p.code, [...p.capabilities].sort()]));
    expect(caps).toEqual({
      free: [],
      premium: ["profile_boost", "sms_alerts"],
      pay_per_post: [],
      growth: ["can_feature_jobs", "can_message_candidates"],
      scale: ["can_feature_jobs", "can_message_candidates", "can_search_candidates"],
    });
  });

  it("every plan lists features; results are copies", async () => {
    const plans = await svc().plans();
    for (const p of plans) expect(p.features.length).toBeGreaterThan(0);
    plans[0]!.features.push("Hacked");
    expect((await svc().plans())[0]!.features).not.toContain("Hacked");
  });
});
