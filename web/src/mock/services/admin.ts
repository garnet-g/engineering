import type { AdminService } from "@/contracts/services";
import type { MockContext } from "../index";

export class MockAdminService implements AdminService {
  constructor(protected readonly ctx: MockContext) {}
}
