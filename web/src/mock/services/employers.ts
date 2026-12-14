import "server-only";
import { MAX_COMPANY_QUERY, type Company } from "@/contracts/companies";
import type { Page } from "@/contracts/core";
import type { JobSummary } from "@/contracts/jobs";
import type { EmployerService } from "@/contracts/services";
import { ABOUT, COMPANIES, DETAILS } from "../fixtures/companies";
import type { MockContext } from "../index";
import { liveSummaries } from "./jobs";

const PER_PAGE = 12;

// Helpers live outside the class: every class method must be an EmployerService method (see endpoints.test).

function known(slug: unknown): slug is string {
  return typeof slug === "string" && Object.prototype.hasOwnProperty.call(COMPANIES, slug);
}

function companyOf(slug: string, live: JobSummary[]): Company {
  const ref = COMPANIES[slug]!;
  const d = DETAILS[slug]!;
  return {
    id: d.id,
    slug,
    name: ref.name,
    industry: d.industry,
    size: d.size,
    website: `https://${slug}.example`,
    logo: ref.logo,
    about: `${ABOUT[slug]} ${d.more}`,
    verified: ref.verified,
    openJobs: live.filter((j) => j.company.slug === slug).length,
  };
}

export class MockEmployerService implements EmployerService {
  constructor(protected readonly ctx: MockContext) {}

  async directory(q: string, page: number): Promise<Page<Company>> {
    const words = (typeof q === "string" ? q : "").slice(0, MAX_COMPANY_QUERY).toLowerCase().split(/\s+/).filter(Boolean);
    const live = liveSummaries(this.ctx, null);
    const all = this.ctx.flags.has("empty_lists") ? [] : Object.keys(COMPANIES).map((slug) => companyOf(slug, live));
    const matching = all
      .filter((c) => words.every((w) => `${c.name} ${c.industry}`.toLowerCase().includes(w)))
      .sort((a, b) => a.name.localeCompare(b.name));
    const pages = Math.max(1, Math.ceil(matching.length / PER_PAGE));
    const current = Math.min(Math.max(1, Math.trunc(page) || 1), pages);
    return { items: matching.slice((current - 1) * PER_PAGE, current * PER_PAGE), page: current, perPage: PER_PAGE, total: matching.length };
  }

  async getPublic(slug: string): Promise<Company | null> {
    return known(slug) ? companyOf(slug, liveSummaries(this.ctx, null)) : null;
  }

  async publicJobs(slug: string, viewerId: string | null = null): Promise<JobSummary[]> {
    if (!known(slug)) return [];
    return liveSummaries(this.ctx, viewerId).filter((j) => j.company.slug === slug);
  }
}
