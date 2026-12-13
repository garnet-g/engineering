import type { JobService } from "@/contracts/services";
import type { MockContext } from "../index";

export class MockJobService implements JobService {
  constructor(protected readonly ctx: MockContext) {}
}
