import "server-only";
import type { Application, ApplicationDetail, ApplicationStatus, ApplyInput, EngineerDashboard } from "@/contracts/applications";
import type { FormState, Page } from "@/contracts/core";
import type { ApplicationService } from "@/contracts/services";
import { ApiError, apiFetch } from "../client";
import { refusalAsForm } from "../form-errors";
import type { HttpConfig } from "../index";

const seg = encodeURIComponent;

/** The backend reads the engineer from the session token; `userId` is not sent. */
export class HttpApplicationService implements ApplicationService {
  constructor(protected readonly cfg: HttpConfig) {}

  private opts() {
    return { baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined };
  }

  async apply(_userId: string, slug: string, input: ApplyInput): Promise<Application | FormState> {
    try {
      return await apiFetch<Application>(`/jobs/${seg(slug)}/applications`, { ...this.opts(), method: "POST", body: input });
    } catch (e) {
      return refusalAsForm(e);
    }
  }

  myApplications(_userId: string, status: ApplicationStatus | null, page: number): Promise<Page<Application>> {
    const qs = new URLSearchParams({ page: String(page), ...(status ? { status } : {}) }).toString();
    return apiFetch(`/me/applications?${qs}`, this.opts());
  }

  async forJob(_userId: string, slug: string): Promise<Application | null> {
    try {
      return await apiFetch<Application>(`/me/applied-jobs/${seg(slug)}`, this.opts());
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  async get(_userId: string, id: string): Promise<ApplicationDetail | null> {
    try {
      return await apiFetch<ApplicationDetail>(`/me/applications/${seg(id)}`, this.opts());
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  async withdraw(_userId: string, id: string): Promise<Application | null> {
    try {
      return await apiFetch<Application>(`/me/applications/${seg(id)}/withdraw`, { ...this.opts(), method: "POST" });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  dashboard(): Promise<EngineerDashboard> {
    return apiFetch("/me/dashboard", this.opts());
  }
}
