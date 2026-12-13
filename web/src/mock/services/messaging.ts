import type { MessagingService } from "@/contracts/services";
import type { MockContext } from "../index";

export class MockMessagingService implements MessagingService {
  constructor(protected readonly ctx: MockContext) {}
}
