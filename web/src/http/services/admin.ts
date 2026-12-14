import "server-only";
import type { AdminService } from "@/contracts/services";
import type { ContactMessage } from "@/contracts/site";
import { apiFetch } from "../client";
import type { HttpConfig } from "../index";

export class HttpAdminService implements AdminService {
  constructor(protected readonly cfg: HttpConfig) {}

  async submitContact(message: ContactMessage, clientIp: string | null): Promise<void> {
    await apiFetch("/contact", {
      method: "POST",
      body: message,
      baseUrl: this.cfg.baseUrl,
      token: this.cfg.token ?? undefined,
      headers: clientIp ? { "X-Forwarded-For": clientIp } : undefined,
    });
  }
}
