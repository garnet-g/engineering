import "server-only";
import type { AuthResult, CurrentUser } from "@/contracts/auth";
import type { AuthService } from "@/contracts/services";
import { ApiError, apiFetch } from "../client";
import type { HttpConfig } from "../index";

export class HttpAuthService implements AuthService {
  constructor(protected readonly cfg: HttpConfig) {}

  authenticate(identifier: string, password: string): Promise<AuthResult> {
    return apiFetch("/auth/login", { method: "POST", body: { identifier, password }, baseUrl: this.cfg.baseUrl });
  }

  async getUser(userId: string): Promise<CurrentUser | null> {
    try {
      return await apiFetch(`/auth/users/${encodeURIComponent(userId)}`, { baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined });
    } catch (e) {
      // 404: no such user. 401: the backend session ended. Either way, nobody is signed in.
      if (e instanceof ApiError && (e.status === 404 || e.status === 401)) return null;
      throw e;
    }
  }
}
