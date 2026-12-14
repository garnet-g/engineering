import "server-only";
import type { UploadService } from "@/contracts/services";
import type { SignedUpload, SignRequest, UploadInfo } from "@/contracts/uploads";
import { ApiError, apiFetch } from "../client";
import type { HttpConfig } from "../index";

const seg = encodeURIComponent;

/** The backend identifies the user (and viewer) by the session token; ids are not sent. */
export class HttpUploadService implements UploadService {
  constructor(protected readonly cfg: HttpConfig) {}

  private opts() {
    return { baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined };
  }

  async sign(_userId: string, req: SignRequest): Promise<SignedUpload | { error: string }> {
    try {
      return await apiFetch<SignedUpload>("/uploads", { ...this.opts(), method: "POST", body: req });
    } catch (e) {
      if (e instanceof ApiError && e.status === 422) {
        const msg = (e.body as { error?: unknown } | null)?.error;
        return { error: typeof msg === "string" ? msg : "This file cannot be uploaded." };
      }
      throw e;
    }
  }

  async get(key: string): Promise<UploadInfo | null> {
    try {
      return await apiFetch<UploadInfo>(`/uploads/${seg(key)}`, this.opts());
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  async signedUrl(key: string): Promise<string | null> {
    try {
      return (await apiFetch<{ url: string }>(`/uploads/${seg(key)}/signed-url`, this.opts())).url;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
      throw e;
    }
  }
}
