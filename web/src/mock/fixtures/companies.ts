import "server-only";
import type { CompanyRef } from "@/contracts/jobs";

/* Fictional employers for the mock services, ported from frontend/app/services/mock/fixtures/companies.py.
   Any likeness to a real company is accidental. */

const ROWS: [name: string, slug: string, verified: boolean][] = [
  ["Mara Structures", "mara-structures", true],
  ["Savanna Grid", "savanna-grid", true],
  ["Nyota Labs", "nyota-labs", true],
  ["Kilele Construction", "kilele-construction", true],
  ["Tembo Rail", "tembo-rail", true],
  // Not yet verified: shows "Verification pending" instead of the badge.
  ["Maji Works", "maji-works", false],
  ["Jua Energy", "jua-energy", true],
  ["Pwani Marine", "pwani-marine", true],
];

export const COMPANIES: Readonly<Record<string, CompanyRef>> = Object.fromEntries(
  ROWS.map(([name, slug, verified]) => [slug, { name, slug, logo: null, verified }]),
);

/** One line about each employer, used in job descriptions. */
export const ABOUT: Readonly<Record<string, string>> = {
  "mara-structures": "Mara Structures is a structural and building services consultancy working on offices, schools and hospitals.",
  "savanna-grid": "Savanna Grid designs and builds transmission and distribution networks for utilities and industry.",
  "nyota-labs": "Nyota Labs builds software for engineering firms, utilities and field teams.",
  "kilele-construction": "Kilele Construction is a contractor delivering roads, drainage and ground works.",
  "tembo-rail": "Tembo Rail maintains locomotives, rolling stock and signalling for freight and passenger lines.",
  "maji-works": "Maji Works designs and runs water supply and treatment schemes for counties and towns.",
  "jua-energy": "Jua Energy installs solar, storage and mini-grid systems for homes, farms and businesses.",
  "pwani-marine": "Pwani Marine repairs and maintains vessels and port equipment on the coast.",
};
