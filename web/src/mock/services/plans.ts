import type { PlanService } from "@/contracts/services";
import type { MockContext } from "../index";

export class MockPlanService implements PlanService {
  constructor(protected readonly ctx: MockContext) {}
}
