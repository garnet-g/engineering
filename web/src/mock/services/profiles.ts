import type { ProfileService } from "@/contracts/services";
import type { MockContext } from "../index";

export class MockProfileService implements ProfileService {
  constructor(protected readonly ctx: MockContext) {}
}
