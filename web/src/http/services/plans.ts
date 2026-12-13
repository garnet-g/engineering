import type { PlanService } from "@/contracts/services";
import type { HttpConfig } from "../index";

export class HttpPlanService implements PlanService {
  constructor(protected readonly cfg: HttpConfig) {}
}
