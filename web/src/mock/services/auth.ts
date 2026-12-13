import type { AuthService } from "@/contracts/services";
import type { MockContext } from "../index";

export class MockAuthService implements AuthService {
  constructor(protected readonly ctx: MockContext) {}
}
