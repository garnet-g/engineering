import type { ISODate, Money } from "@/contracts/core";

/** A company as shown on a job: name, slug for its public page, logo URL if any, verified flag. */
export type CompanyRef = { name: string; slug: string; logo: string | null; verified: boolean };

/** One job in a list or card. Salary is monthly; either end may be missing. */
export type JobSummary = {
  id: string;
  slug: string;
  title: string;
  company: CompanyRef;
  location: string;
  remote: boolean;
  type: string;
  discipline: string;
  salaryMin: Money | null;
  salaryMax: Money | null;
  postedAt: ISODate;
  expiresAt: ISODate | null;
  saved: boolean;
};
