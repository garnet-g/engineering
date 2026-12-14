import "server-only";
import type { Company } from "@/contracts/companies";
import type { Page } from "@/contracts/core";
import type { JobSummary } from "@/contracts/jobs";
import type { EmployerService } from "@/contracts/services";
import { ApiError, apiFetch } from "../client";
import type { HttpConfig } from "../index";

const seg = encodeURIComponent;

export class HttpEmployerService implements EmployerService {
  constructor(protected readonly cfg: HttpConfig) {}

  directory(q: string, page: number): Promise<Page<Company>> {
    const qs = new URLSearchParams({ q, page: String(Math.max(1, Math.trunc(page) || 1)) }).toString();
    return apiFetch(`/companies?${qs}`, { baseUrl: this.cfg.baseUrl });
  }

  async getPublic(slug: string): Promise<Company | null> {
    try {
      return await apiFetch(`/companies/${seg(slug)}`, { baseUrl: this.cfg.baseUrl });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  }

  async publicJobs(slug: string): Promise<JobSummary[]> {
    try {
      // The backend sets `saved` from the session token (the viewer), as for job search.
      return await apiFetch(`/companies/${seg(slug)}/jobs`, { baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined });
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return [];
      throw e;
    }
  }
}
