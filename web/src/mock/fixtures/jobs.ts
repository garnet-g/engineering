import "server-only";
import type { JobDetail, JobStatus } from "@/contracts/jobs";
import { ABOUT, COMPANIES } from "./companies";

/* Fictional job listings for the mock services, ported from frontend/app/services/mock/fixtures/jobs.py
   (same ids and slugs). Salaries are KES per month. Dates are relative to when the fixtures load, so the
   listing always looks current. EXPIRED_SLUG is always expired; the `expired_job` dev scenario also
   expires SCENARIO_EXPIRED_SLUG (the first job). Two extra rows, not in the Flask set, cover the draft
   and pending_review states. */

export const EXPIRED_SLUG = "site-engineer-drainage-kilele-construction";
export const SCENARIO_EXPIRED_SLUG = "senior-structural-engineer-mara-structures";
export const UNVERIFIED_COMPANY = "maji-works";

/** Extra apply questions, by job slug (P04). Other jobs ask none. */
export const QUESTIONS: Readonly<Record<string, readonly { id: string; label: string; required: boolean }[]>> = {
  "electrical-design-engineer-savanna-grid": [
    { id: "q-notice", label: "How much notice do you need to give?", required: true },
    { id: "q-solar", label: "Tell us about a solar or grid project you worked on.", required: false },
  ],
};

/** Jobs each demo user has already saved, oldest save first. j-128 has expired (E06 shows the marker). */
export const SAVED: Readonly<Record<string, readonly string[]>> = { "u-eng-wanjiru": ["j-128", "j-109", "j-122"], "u-eng-amina": ["j-124"] };

/** Work common to every role in a discipline; each job adds its own lines. */
const DUTIES: Record<string, string[]> = {
  Civil: [
    "Prepare and check calculations and drawings to current standards",
    "Coordinate with architects, contractors and clients",
    "Visit site to resolve queries and inspect works",
  ],
  Electrical: [
    "Prepare designs, single-line diagrams and cable schedules",
    "Test and commission equipment with the site team",
    "Keep records that meet the client's and the regulator's requirements",
  ],
  Mechanical: [
    "Plan and carry out planned and breakdown maintenance",
    "Investigate failures and recommend lasting fixes",
    "Keep equipment records and spares lists up to date",
  ],
  Software: [
    "Design, build and test features with a small product team",
    "Review code and help keep the codebase easy to change",
    "Work with engineers in the field to understand what they need",
  ],
};

const NEEDS: Record<string, string> = {
  Civil: "Degree in civil or structural engineering",
  Electrical: "Degree or diploma in electrical engineering",
  Mechanical: "Degree or diploma in mechanical engineering",
  Software: "Degree in computing or engineering, or equivalent experience",
};

type Row = [
  title: string,
  company: string,
  location: string,
  type: string,
  discipline: string,
  salaryK: [number, number] | null,
  daysAgo: number,
  applicants: number,
  body: string | null,
  skills: string[],
  about: string,
  status?: JobStatus,
];

const ROWS: Row[] = [
  ["Senior Structural Engineer", "mara-structures", "Nairobi", "Full-time", "Civil", [280, 380], 2, 14, "EBK",
    ["Revit", "ETABS", "Eurocode", "Site supervision"],
    "Lead the structural design of mid-rise buildings from concept to handover and mentor two graduate engineers."],
  ["Site Engineer, Roads", "kilele-construction", "Mombasa", "Full-time", "Civil", [150, 210], 5, 22, "EBK",
    ["Civil 3D", "Setting out", "BoQ", "Contracts"],
    "Run day-to-day works on a county road upgrade, from setting out to measurement and handover."],
  ["Water Treatment Process Engineer", "maji-works", "Kisumu", "Full-time", "Civil", [170, 240], 7, 4, "EBK",
    ["Process design", "EPANET", "Commissioning"],
    "Design and commission treatment works for a growing lakeside town."],
  ["Highway Design Engineer", "kilele-construction", "Nairobi", "Full-time", "Civil", [220, 300], 3, 11, "EBK",
    ["Civil 3D", "OpenRoads", "Pavement design"],
    "Produce geometric and pavement designs for urban roads and junctions."],
  ["Graduate Civil Engineer", "mara-structures", "Eldoret", "Graduate", "Civil", [65, 85], 1, 37, null,
    ["AutoCAD", "Site diaries", "Teamwork"],
    "Join a two-year graduate programme with time on site and in the design office."],
  ["Water Network Engineer", "maji-works", "Nakuru", "Contract", "Civil", [160, 220], 9, 6, "EBK",
    ["EPANET", "WaterGEMS", "GIS"],
    "Model and extend a town's water network and reduce losses on the worst zones."],
  ["Quantity Surveyor, Building Works", "mara-structures", "Thika", "Full-time", "Civil", [140, 190], 12, 9, null,
    ["BoQ", "CostX", "Contracts"],
    "Prepare bills of quantities and value work on school and clinic projects."],
  ["Geotechnical Engineer", "kilele-construction", "Nairobi", "Contract", "Civil", [200, 270], 15, 5, "EBK",
    ["PLAXIS", "Site investigation", "Foundations"],
    "Plan site investigations and design foundations and retaining walls."],
  ["Electrical Design Engineer", "savanna-grid", "Nairobi", "Full-time", "Electrical", [220, 300], 0.2, 6, "EBK",
    ["AutoCAD", "ETAP", "MV/LV design", "SCADA"],
    "Design medium and low voltage distribution for commercial and industrial clients."],
  ["Solar PV Project Engineer", "jua-energy", "Nakuru", "Full-time", "Electrical", [180, 250], 4, 17, "EPRA",
    ["PVsyst", "Grid tie", "Commissioning"],
    "Deliver rooftop and ground-mounted solar projects for farms and factories."],
  ["Protection and Control Engineer", "savanna-grid", "Mombasa", "Full-time", "Electrical", [240, 320], 6, 8, "EBK",
    ["Relay settings", "IEC 61850", "ETAP"],
    "Set and test protection schemes for substations on the coast."],
  ["Mini-grid Field Engineer", "jua-energy", "Kisumu", "Contract", "Electrical", [120, 170], 10, 13, "EPRA",
    ["Solar PV", "Batteries", "Site surveys"],
    "Survey, install and maintain village mini-grids around the lake region."],
  ["Graduate Electrical Engineer", "savanna-grid", "Thika", "Graduate", "Electrical", [70, 90], 2, 52, null,
    ["AutoCAD", "Wiring regulations", "Testing"],
    "Rotate through design, construction and testing teams over two years."],
  ["Substation Commissioning Engineer", "savanna-grid", "Eldoret", "Contract", "Electrical", [230, 300], 18, 7, "EBK",
    ["Commissioning", "Switchgear", "Testing"],
    "Commission new 33/11 kV substations in the North Rift."],
  ["Battery Storage Engineer", "jua-energy", "Nairobi", "Full-time", "Electrical", [250, 330], 8, 5, "EPRA",
    ["Battery systems", "Inverters", "Modelling"],
    "Size and specify battery systems for commercial sites and mini-grids."],
  ["Mechanical Maintenance Engineer", "tembo-rail", "Nairobi", "Full-time", "Mechanical", [190, 260], 7, 9, "IEK",
    ["SolidWorks", "Rolling stock", "Reliability", "HSE"],
    "Keep a fleet of locomotives running safely and on time."],
  ["Graduate Mechanical Engineer", "pwani-marine", "Mombasa", "Graduate", "Mechanical", [70, 90], 0.8, 48, null,
    ["AutoCAD", "Maintenance", "Teamwork"],
    "Learn vessel and port equipment maintenance alongside experienced engineers."],
  ["HVAC Design Engineer", "mara-structures", "Nairobi", "Full-time", "Mechanical", [200, 280], 5, 10, "EBK",
    ["HVAC load calculations", "Revit MEP", "Ductwork"],
    "Design ventilation and cooling for hospitals and offices."],
  ["Marine Engineer", "pwani-marine", "Mombasa", "Full-time", "Mechanical", [260, 350], 11, 6, null,
    ["Diesel engines", "Dry docking", "Class surveys"],
    "Plan dry dockings and lead engine overhauls on tugs and workboats."],
  ["Rolling Stock Reliability Engineer", "tembo-rail", "Nakuru", "Contract", "Mechanical", [210, 280], 14, 4, "IEK",
    ["Reliability", "Root cause analysis", "Rolling stock"],
    "Find and fix the causes of repeat failures on wagons and coaches."],
  ["Pump Station Mechanical Engineer", "maji-works", "Kisumu", "Full-time", "Mechanical", null, 6, 3, null,
    ["Pumps", "Maintenance planning", "Commissioning"],
    "Look after pumps, valves and standby generators across twelve stations."],
  ["Backend Engineer, Python", "nyota-labs", "Remote", "Contract", "Software", [250, 350], 3, 31, null,
    ["Python", "Flask", "PostgreSQL", "Docker"],
    "Build the services behind a job management tool used by field engineers."],
  ["Embedded Software Engineer", "nyota-labs", "Nairobi", "Full-time", "Software", [230, 310], 1, 12, null,
    ["C", "RTOS", "STM32", "Testing"],
    "Write firmware for metering and monitoring devices."],
  ["Data Engineer", "nyota-labs", "Remote", "Full-time", "Software", [260, 360], 9, 19, null,
    ["SQL", "Airflow", "Python"],
    "Build pipelines that bring sensor and billing data together."],
  ["GIS Developer", "maji-works", "Remote", "Contract", "Software", [180, 240], 13, 8, null,
    ["QGIS", "PostGIS", "Python"],
    "Build mapping tools for water networks and customer connections."],
  ["SCADA Software Engineer", "savanna-grid", "Nairobi", "Full-time", "Software", [240, 320], 4, 10, null,
    ["SCADA", "Python", "Modbus"],
    "Develop and support control room software for distribution networks."],
  ["Train Control Software Engineer", "tembo-rail", "Eldoret", "Full-time", "Software", null, 16, 3, null,
    ["C++", "Safety systems", "Testing"],
    "Maintain and test train control software to railway safety standards."],
  // Always expired: the gone (410) page.
  ["Site Engineer, Drainage", "kilele-construction", "Thika", "Contract", "Civil", [140, 180], 45, 26, "EBK",
    ["Drainage design", "Setting out", "BoQ"],
    "Supervise storm drainage works on an industrial estate.", "expired"],
  // Not public: a draft and a job waiting for moderation (404 for visitors, never saveable).
  ["Structural Draughtsperson", "mara-structures", "Nairobi", "Contract", "Civil", [90, 120], 1, 0, null,
    ["AutoCAD", "Revit", "Detailing"],
    "Prepare general arrangement and reinforcement drawings for building projects.", "draft"],
  ["Instrumentation Technician", "jua-energy", "Nakuru", "Full-time", "Electrical", [80, 110], 0.5, 0, "EPRA",
    ["Instrumentation", "Calibration", "PLC"],
    "Install and calibrate metering and monitoring equipment on solar sites.", "pending_review"],
];

function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const DAY = 86_400_000;
const KES = (thousands: number) => ({ amount: thousands * 1000, currency: "KES" });

/** Fresh job records (with empty `similar`) dated relative to `now`. */
export function buildJobs(now: Date): JobDetail[] {
  return ROWS.map(([title, co, location, type, discipline, salary, days, applicants, body, skills, about, status], n) => {
    const company = COMPANIES[co]!;
    const posted = new Date(now.getTime() - days * DAY);
    const requirements = [NEEDS[discipline]!];
    if (body) requirements.push(`Registered with ${body}, or able to register`);
    if (type !== "Graduate") requirements.push("Three or more years of relevant experience");
    requirements.push(`Confident with ${skills.slice(0, 2).join(", ")}`);
    return {
      id: `j-${101 + n}`,
      slug: `${slugify(title)}-${co}`,
      title,
      company: { ...company },
      location,
      remote: location === "Remote",
      type,
      discipline,
      salaryMin: salary ? KES(salary[0]) : null,
      salaryMax: salary ? KES(salary[1]) : null,
      postedAt: posted.toISOString(),
      expiresAt: new Date(posted.getTime() + 30 * DAY).toISOString(),
      saved: false,
      descriptionHtml: `<p>${escapeHtml(about)}</p><p>${escapeHtml(ABOUT[co]!)}</p>`,
      responsibilities: [...DUTIES[discipline]!],
      requirements,
      skills: [...skills],
      registrationRequired: body,
      applicantCount: applicants,
      status: status ?? "live",
      similar: [],
      questions: (QUESTIONS[`${slugify(title)}-${co}`] ?? []).map((q) => ({ ...q })),
    };
  });
}
