import type { ApplicationService } from "@/contracts/services";
import type { MockContext } from "../index";

export class MockApplicationService implements ApplicationService {
  constructor(protected readonly ctx: MockContext) {}
}
