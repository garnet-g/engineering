import "server-only";
import type { Plan } from "@/contracts/plans";
import type { PlanService } from "@/contracts/services";
import { PLANS } from "../fixtures/plans";
import type { MockContext } from "../index";

export class MockPlanService implements PlanService {
  constructor(protected readonly ctx: MockContext) {}

  async plans(): Promise<Plan[]> {
    return structuredClone(PLANS) as Plan[];
  }
}
