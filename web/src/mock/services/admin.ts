import "server-only";
import type { AdminService } from "@/contracts/services";
import type { ContactMessage } from "@/contracts/site";
import type { MockContext } from "../index";
import { getStore, registerSeed, type Store } from "../store";

/** A received contact message and the sender's address, as the backend would record it. */
export type StoredContact = ContactMessage & { clientIp: string | null };

registerSeed("admin", (s) => {
  s.data["contact.messages"] = [] as StoredContact[];
});

/** Contact form messages received, oldest first (shared, mutable). For mock services and tests only. */
export function contactMessagesInStore(s: Store): StoredContact[] {
  return s.data["contact.messages"] as StoredContact[];
}

export class MockAdminService implements AdminService {
  constructor(protected readonly ctx: MockContext) {}

  async submitContact(message: ContactMessage, clientIp: string | null): Promise<void> {
    contactMessagesInStore(getStore()).push({ ...message, clientIp });
  }
}
