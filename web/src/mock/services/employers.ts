import type { EmployerService } from "@/contracts/services";
import type { MockContext } from "../index";

export class MockEmployerService implements EmployerService {
  constructor(protected readonly ctx: MockContext) {}
}
