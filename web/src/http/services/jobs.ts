import "server-only";
import type { Alert, AlertFrequency } from "@/contracts/alerts";
import type { FormState, Page } from "@/contracts/core";
import type { CityCount, CompanyRef, JobDetail, JobFilters, JobStatus, JobSummary } from "@/contracts/jobs";
import type { JobService } from "@/contracts/services";
import { filtersToQuery } from "@/features/jobs/filters";
import { ApiError, apiFetch } from "../client";
import { refusalAsForm } from "../form-errors";
import type { HttpConfig } from "../index";

/** A 404 from the API means "no such record": null, as the contract says. */
async function orNull<T>(p: Promise<T>): Promise<T | null> {
  try {
    return await p;
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

const seg = encodeURIComponent;

export class HttpJobService implements JobService {
  constructor(protected readonly cfg: HttpConfig) {}

  search(filters: JobFilters): Promise<Page<JobSummary>> {
    const qs = new URLSearchParams(filtersToQuery(filters)).toString();
    return apiFetch(`/jobs${qs ? `?${qs}` : ""}`, { baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined });
  }

  get(slug: string): Promise<JobDetail | null> {
    return orNull(apiFetch(`/jobs/${seg(slug)}`, { baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined }));
  }

  status(slug: string): Promise<JobStatus | "removed" | null> {
    return orNull(
      apiFetch<{ status: JobStatus | "removed" }>(`/jobs/${seg(slug)}/status`, { baseUrl: this.cfg.baseUrl }).then((r) => r.status),
    );
  }

  latest(n: number): Promise<JobSummary[]> {
    // The backend sets `saved` from the session token (the viewer), as for search.
    return apiFetch(`/job-feed/latest?n=${Math.max(0, Math.trunc(n))}`, { baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined });
  }

  cityCounts(): Promise<CityCount[]> {
    return apiFetch("/job-feed/city-counts", { baseUrl: this.cfg.baseUrl });
  }

  hiringCompanies(n: number): Promise<CompanyRef[]> {
    return apiFetch(`/hiring-companies?n=${Math.max(0, Math.trunc(n))}`, { baseUrl: this.cfg.baseUrl });
  }

  toggleSaved(_userId: string, jobId: string): Promise<{ saved: boolean } | null> {
    return orNull(
      apiFetch(`/me/saved-jobs/${seg(jobId)}/toggle`, { method: "POST", baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined }),
    );
  }

  private user() {
    return { baseUrl: this.cfg.baseUrl, token: this.cfg.token ?? undefined };
  }

  saved(_userId: string, page: number): Promise<Page<JobSummary & { status: JobStatus }>> {
    return apiFetch(`/me/saved-jobs?page=${Math.max(1, Math.trunc(page) || 1)}`, this.user());
  }

  async unsave(_userId: string, jobId: string): Promise<boolean> {
    const r = await orNull(apiFetch<{ removed: boolean }>(`/me/saved-jobs/${seg(jobId)}`, { ...this.user(), method: "DELETE" }));
    return r?.removed ?? false;
  }

  alerts(): Promise<Alert[]> {
    return apiFetch("/me/alerts", this.user());
  }

  async createAlert(_userId: string, filters: JobFilters, frequency: AlertFrequency): Promise<Alert | FormState> {
    try {
      return await apiFetch<Alert>("/me/alerts", { ...this.user(), method: "POST", body: { filters: { ...filters, page: 1, sort: "newest" }, frequency } });
    } catch (e) {
      return refusalAsForm(e);
    }
  }

  toggleAlert(_userId: string, alertId: string): Promise<Alert | null> {
    return orNull(apiFetch(`/me/alerts/${seg(alertId)}/toggle`, { ...this.user(), method: "POST" }));
  }

  async deleteAlert(_userId: string, alertId: string): Promise<boolean> {
    try {
      await apiFetch<unknown>(`/me/alerts/${seg(alertId)}`, { ...this.user(), method: "DELETE" });
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return false;
      throw e;
    }
  }
}
