import "server-only";
import type { Plan } from "@/contracts/plans";
import type { PlanService } from "@/contracts/services";
import { apiFetch } from "../client";
import type { HttpConfig } from "../index";

export class HttpPlanService implements PlanService {
  constructor(protected readonly cfg: HttpConfig) {}

  plans(): Promise<Plan[]> {
    return apiFetch("/plans", { baseUrl: this.cfg.baseUrl });
  }
}
