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

  async getUser(userId: string, sessionToken: string | null): Promise<CurrentUser | null> {
    if (!sessionToken) return null;
    try {
      // The user's own backend session token, so a revocation on the backend signs them out here.
      return await apiFetch(`/auth/users/${encodeURIComponent(userId)}`, { baseUrl: this.cfg.baseUrl, token: sessionToken });
    } catch (e) {
      // 404: no such user. 401: the backend session was revoked or expired. Either way, nobody is signed in.
      if (e instanceof ApiError && (e.status === 404 || e.status === 401)) return null;
      throw e;
    }
  }

  async logout(sessionToken: string): Promise<void> {
    try {
      await apiFetch("/auth/logout", { method: "POST", baseUrl: this.cfg.baseUrl, token: sessionToken });
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return; // already ended
      throw e;
    }
  }
}
