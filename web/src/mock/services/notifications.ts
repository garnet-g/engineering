import type { NotificationService } from "@/contracts/services";
import type { MockContext } from "../index";

export class MockNotificationService implements NotificationService {
  constructor(protected readonly ctx: MockContext) {}
}
