import "server-only";
import type { EngineerProfile } from "@/contracts/profiles";
import type { ProfileService } from "@/contracts/services";
import { ApiError, apiFetch } from "../client";
import type { HttpConfig } from "../index";

export class HttpProfileService implements ProfileService {
  constructor(protected readonly cfg: HttpConfig) {}

  /** The backend filters for the session token's user (the viewer); `viewer` is not sent. */
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the viewer is the session token
  async getPublic(handle: string, _viewer?: unknown): Promise<EngineerProfile | null> {
    try {
      return await apiFetch(`/engineers/${encodeURIComponent(handle)}`, { baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }
}
