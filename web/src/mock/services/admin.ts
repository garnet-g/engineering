import "server-only";
import type { AdminService } from "@/contracts/services";
import type { ContactMessage } from "@/contracts/site";
import type { MockContext } from "../index";
import { getStore, registerSeed, type Store } from "../store";

registerSeed("admin", (s) => {
  s.data["contact.messages"] = [] as ContactMessage[];
});

/** Contact form messages received, oldest first (shared, mutable). For mock services and tests only. */
export function contactMessagesInStore(s: Store): ContactMessage[] {
  return s.data["contact.messages"] as ContactMessage[];
}

export class MockAdminService implements AdminService {
  constructor(protected readonly ctx: MockContext) {}

  async submitContact(message: ContactMessage): Promise<void> {
    contactMessagesInStore(getStore()).push({ ...message });
  }
}
