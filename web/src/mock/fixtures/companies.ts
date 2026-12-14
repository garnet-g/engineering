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

/** Public page details. Websites use the reserved `.example` domain so they never point at a real site. */
export const DETAILS: Readonly<Record<string, { id: string; industry: string; size: string; more: string }>> = {
  "mara-structures": { id: "c-mara", industry: "Structural and building services engineering", size: "51 to 200 people", more: "Teams work from Nairobi and on site across the country, with graduate engineers in every design team." },
  "savanna-grid": { id: "c-savanna", industry: "Power transmission and distribution", size: "201 to 500 people", more: "Its engineers design, build, test and commission substations and lines from 11 kV upwards." },
  "nyota-labs": { id: "c-nyota", industry: "Software", size: "11 to 50 people", more: "A small product team that works closely with the engineers who use its tools in the field." },
  "kilele-construction": { id: "c-kilele", industry: "Civil engineering contracting", size: "201 to 500 people", more: "Projects run from setting out to handover, with site teams supported by a design office in Nairobi." },
  "tembo-rail": { id: "c-tembo", industry: "Rail engineering and maintenance", size: "501 to 1,000 people", more: "Depots and workshops keep freight and passenger fleets safe and on time." },
  "maji-works": { id: "c-maji", industry: "Water and sanitation", size: "51 to 200 people", more: "It plans, builds and operates schemes from intake to customer connection." },
  "jua-energy": { id: "c-jua", industry: "Solar and energy storage", size: "51 to 200 people", more: "Field teams survey, install and maintain systems, backed by an in-house design team." },
  "pwani-marine": { id: "c-pwani", industry: "Marine engineering", size: "11 to 50 people", more: "Its workshop and dry dock teams look after tugs, workboats and port equipment." },
};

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
