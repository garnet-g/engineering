import "server-only";
import type { FormState } from "@/contracts/core";
import type { Completeness, EngineerProfile, OwnProfile, ProfileStep, StepValues, Visibility } from "@/contracts/profiles";
import type { ProfileService } from "@/contracts/services";
import { ApiError, apiFetch } from "../client";
import { refusalAsForm } from "../form-errors";
import type { HttpConfig } from "../index";

const seg = encodeURIComponent;

/** The backend filters for, and acts as, the session token's user; viewer and user ids are not sent. */
export class HttpProfileService implements ProfileService {
  constructor(protected readonly cfg: HttpConfig) {}

  private opts() {
    return { baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined };
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the viewer is the session token
  async getPublic(handle: string, _viewer?: unknown): Promise<EngineerProfile | null> {
    try {
      return await apiFetch(`/engineers/${seg(handle)}`, this.opts());
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  getOwn(): Promise<OwnProfile> {
    return apiFetch("/me/profile", this.opts());
  }

  async saveStep<S extends ProfileStep>(_userId: string, step: S, values: StepValues[S]): Promise<OwnProfile | FormState> {
    try {
      return await apiFetch<OwnProfile>(`/me/profile/steps/${seg(step)}`, { ...this.opts(), method: "PUT", body: values });
    } catch (e) {
      return refusalAsForm(e);
    }
  }

  setVisibility(_userId: string, visibility: Visibility): Promise<OwnProfile> {
    return apiFetch("/me/profile/visibility", { ...this.opts(), method: "PUT", body: { visibility } });
  }

  /** The backend computes it; every profile it returns carries it. */
  completeness(profile: EngineerProfile): Completeness {
    return profile.completeness;
  }
}
