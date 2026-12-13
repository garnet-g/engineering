// Sample data for /dev/styleguide only. Fictional people and employers.
import type { CurrentUser } from "@/contracts/auth";
import type { FormState, Page } from "@/contracts/core";
import type { JobSummary } from "@/contracts/jobs";
import type { CompanyCardData } from "@/components/cards/CompanyCard";
import type { EngineerCardData } from "@/components/cards/EngineerCard";
import type { PriceCardPlan } from "@/components/cards/PriceCard";

const KES = (amount: number) => ({ amount, currency: "KES" });

export const sampleJobs: JobSummary[] = [
  {
    id: "j1",
    slug: "senior-structural-engineer-mara",
    title: "Senior Structural Engineer",
    company: { name: "Mara Structures", slug: "mara-structures", logo: null, verified: true },
    location: "Nairobi, Kenya",
    remote: false,
    type: "Full-time",
    discipline: "Civil",
    salaryMin: KES(280000),
    salaryMax: KES(380000),
    postedAt: "2026-12-12T09:00:00Z",
    expiresAt: "2027-01-11T09:00:00Z",
    saved: false,
  },
  {
    id: "j2",
    slug: "electrical-design-engineer-savanna",
    title: "Electrical Design Engineer",
    company: { name: "Savanna Grid", slug: "savanna-grid", logo: null, verified: true },
    location: "Nairobi · Hybrid",
    remote: false,
    type: "Full-time",
    discipline: "Electrical",
    salaryMin: KES(220000),
    salaryMax: null,
    postedAt: "2026-12-13T05:00:00Z",
    expiresAt: null,
    saved: true,
  },
  {
    id: "j3",
    slug: "backend-engineer-python-nyota",
    title: "Backend Engineer, Python",
    company: { name: "Nyota Labs", slug: "nyota-labs", logo: null, verified: true },
    location: "Remote · Africa",
    remote: true,
    type: "Contract",
    discipline: "Software",
    salaryMin: null,
    salaryMax: KES(350000),
    postedAt: "2026-12-10T09:00:00Z",
    expiresAt: null,
    saved: false,
  },
  {
    id: "j4",
    slug: "water-treatment-process-engineer-maji",
    title: "Water Treatment Process Engineer",
    company: { name: "Maji Works", slug: "maji-works", logo: null, verified: false },
    location: "Kisumu, Kenya",
    remote: false,
    type: "Full-time",
    discipline: "Civil",
    salaryMin: null,
    salaryMax: null,
    postedAt: "2026-11-22T09:00:00Z",
    expiresAt: null,
    saved: false,
  },
];

export const sampleCompanies: CompanyCardData[] = [
  { slug: "savanna-grid", name: "Savanna Grid", industry: "Power and energy", verified: true, openJobs: 4 },
  { slug: "maji-works", name: "Maji Works", industry: "Water", verified: false, openJobs: 1 },
  { slug: "tembo-rail", name: "Tembo Rail", industry: null, verified: true, openJobs: 0 },
];

export const sampleEngineers: EngineerCardData[] = [
  {
    handle: "wanjiru-kamau",
    name: "Wanjiru Kamau",
    headline: "Structural engineer, 6 years",
    discipline: "Civil",
    location: "Nairobi",
    avatarUrl: null,
    skills: ["ETABS", "Revit", "Eurocode", "Site supervision", "BoQ"],
    registration: { body: "EBK", verified: true },
  },
  {
    handle: "otieno-achieng",
    name: "Otieno Achieng",
    headline: "Graduate mechanical engineer",
    discipline: "Mechanical",
    location: "Mombasa",
    avatarUrl: null,
    skills: [],
    registration: null,
  },
];

/** Placeholder plans from base spec 5.7 (display values only). */
export const samplePlans: PriceCardPlan[] = [
  { code: "pay_per_post", name: "Pay per post", price: KES(3000), period: "job", features: ["One live job for 30 days", "Applicant pipeline"] },
  { code: "growth", name: "Growth", price: KES(12000), period: "month", features: ["5 live jobs", "Featured listing", "Message candidates"] },
  { code: "free", name: "Free", price: KES(0), period: null, features: ["Apply to jobs", "Save jobs", "Job alerts"] },
];

export const sampleForm: FormState = {
  status: "error",
  values: { email: "wanjiru@", title: "Site Engineer" },
  errors: {
    email: ["Enter an email address like name@example.com."],
    body: ["Choose the body you are registered with."],
    terms: ["Accept the terms to continue."],
    type: ["Choose a job type."],
  },
  formErrors: ["We could not save the form. Fix the fields marked below."],
};

export const samplePages: { label: string; page: Page<unknown> }[] = [
  { label: "first of 5", page: { items: [], page: 1, perPage: 20, total: 95 } },
  { label: "middle of 10", page: { items: [], page: 4, perPage: 20, total: 200 } },
  { label: "last of 5", page: { items: [], page: 5, perPage: 20, total: 95 } },
  { label: "single page (renders nothing)", page: { items: [], page: 1, perPage: 20, total: 4 } },
];

const base: CurrentUser = {
  id: "u-eng",
  name: "Wanjiru Kamau",
  initials: "WK",
  avatarUrl: null,
  role: "engineer",
  emailVerified: true,
  phoneVerified: true,
  company: null,
  companyRole: null,
  plan: "free",
  permissions: [],
  unreadNotifications: 3,
  unreadMessages: 2,
};

export const sampleUsers = {
  engineer: base,
  employer: {
    ...base,
    id: "u-emp",
    name: "Achieng Otieno",
    initials: "AO",
    role: "employer",
    company: { id: "c-savanna", name: "Savanna Grid", verified: true, plan: "growth", capabilities: ["can_feature_jobs", "can_message_candidates"] },
    companyRole: "owner",
    unreadNotifications: 0,
    unreadMessages: 5,
  },
  admin: {
    ...base,
    id: "u-adm",
    name: "Mwangi Njoroge",
    initials: "MN",
    role: "admin",
    permissions: ["verify", "moderate", "users", "content", "audit"],
    unreadNotifications: 0,
    unreadMessages: 0,
  },
} satisfies Record<string, CurrentUser>;
