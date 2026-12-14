import "server-only";
import type { Money } from "@/contracts/core";
import type { Certification, Education, Experience, OwnFile, PortfolioItem, Registration, Visibility } from "@/contracts/profiles";

/* Fictional engineer profiles for the mock services. People, schools and contact details are made up;
   employers are the fictional fixture companies. Emails use example.com, phone numbers a test range. */

/** The per-field switches on the privacy tab (E12). All off by default. */
export type Privacy = { showEmail: boolean; showPhone: boolean; showSalary: boolean; showEmployer: boolean };

/** A profile as the store keeps it: everything, plus its owner and privacy switches. Never sent to a page as is. */
export type StoredProfile = {
  ownerId: string;
  handle: string;
  name: string;
  avatarUrl: string | null;
  headline: string | null;
  discipline: string | null;
  subDiscipline: string | null;
  yearsExperience: number | null;
  location: string | null;
  availability: string | null;
  bio: string | null;
  skills: string[];
  software: string[];
  /** Every experience carries its employer here; the service drops the current one when hidden. */
  experiences: (Experience & { employer: string })[];
  education: Education[];
  /** `file` is the uploaded certificate, if any: only its owner ever sees it. */
  certifications: (Certification & { file?: OwnFile | null })[];
  portfolio: PortfolioItem[];
  registration: Registration | null;
  visibility: Visibility;
  privacy: Privacy;
  email: string;
  phone: string;
  expectedSalary: Money | null;
  /** The CV applications can use (an upload of kind cv). */
  cv?: OwnFile | null;
};

/** The demo engineer's CV upload (seeded by the mock upload service). */
export const DEMO_CV_KEY = `up_${"demo-cv-wanjiru-kamau".padEnd(32, "0")}`;
export const DEMO_CV_NAME = "Wanjiru Kamau CV.pdf";

/** The demo engineer's own profile (public, every switch off). */
export const OWN_HANDLE = "wanjiru-kamau";
/** Public, every switch on: contact details shown. */
export const OPEN_HANDLE = "amina-otieno";
/** Verified employers only. */
export const EMPLOYERS_HANDLE = "mercy-njeri";
/** Hidden, owned by someone who is not a demo account. */
export const HIDDEN_HANDLE = "james-mwangi";

const OFF: Privacy = { showEmail: false, showPhone: false, showSalary: false, showEmployer: false };
const ON: Privacy = { showEmail: true, showPhone: true, showSalary: true, showEmployer: true };
const KES = (amount: number): Money => ({ amount, currency: "KES" });

export function buildProfiles(): StoredProfile[] {
  return [
    {
      ownerId: "u-eng-wanjiru",
      handle: OWN_HANDLE,
      name: "Wanjiru Kamau",
      avatarUrl: null,
      headline: "Structural engineer, mid-rise buildings",
      discipline: "Civil",
      subDiscipline: "Structural",
      yearsExperience: 6,
      location: "Nairobi",
      availability: "One month notice",
      bio: "I design reinforced concrete and steel frames for offices, schools and clinics, and I enjoy the time on site that turns drawings into buildings.",
      skills: ["Structural design", "Site supervision", "Eurocode", "Reinforced concrete"],
      software: ["ETABS", "Revit", "AutoCAD"],
      experiences: [
        { title: "Structural Engineer", employer: "Mara Structures", location: "Nairobi", start: "2022-03-01T00:00:00Z", end: null, summary: "Design lead on three mid-rise buildings from concept to handover." },
        { title: "Graduate Engineer", employer: "Kilele Construction", location: "Mombasa", start: "2019-09-01T00:00:00Z", end: "2022-02-28T00:00:00Z", summary: "Site and design office rotations on road and drainage works." },
      ],
      education: [{ institution: "Highlands University of Technology", qualification: "BSc", field: "Civil Engineering", year: 2019 }],
      certifications: [{ name: "Corporate member", issuer: "IEK", year: 2023, verified: true }],
      portfolio: [{ title: "Four-storey clinic frame", description: "Concept to construction drawings for a reinforced concrete frame.", url: null }],
      registration: { body: "EBK", number: "A-10231", verified: true },
      visibility: "public",
      privacy: { ...OFF },
      email: "wanjiru.kamau@example.com",
      phone: "+254700000101",
      expectedSalary: KES(320_000),
      cv: { key: DEMO_CV_KEY, name: DEMO_CV_NAME },
    },
    {
      ownerId: "u-eng-amina",
      handle: OPEN_HANDLE,
      name: "Amina Otieno",
      avatarUrl: null,
      headline: "Electrical design engineer, MV and LV networks",
      discipline: "Electrical",
      subDiscipline: "Power distribution",
      yearsExperience: 4,
      location: "Mombasa",
      availability: "Available now",
      bio: "I design medium and low voltage distribution for commercial and industrial sites and test it with the commissioning team.",
      skills: ["MV/LV design", "Protection", "Testing and commissioning"],
      software: ["ETAP", "AutoCAD"],
      experiences: [
        { title: "Electrical Design Engineer", employer: "Savanna Grid", location: "Mombasa", start: "2023-01-09T00:00:00Z", end: null, summary: "Single-line diagrams, cable schedules and protection settings for substations." },
        { title: "Electrical Technician", employer: "Jua Energy", location: "Kisumu", start: "2020-06-01T00:00:00Z", end: "2022-12-16T00:00:00Z", summary: null },
      ],
      education: [{ institution: "Coast Polytechnic", qualification: "Diploma", field: "Electrical Engineering", year: 2020 }],
      certifications: [],
      portfolio: [{ title: "Substation protection study", description: "Relay coordination for a 33/11 kV substation.", url: "https://portfolio.example/amina/protection" }],
      registration: { body: "EBK", number: "G-4471", verified: false },
      visibility: "public",
      privacy: { ...ON },
      email: "amina.otieno@example.com",
      phone: "+254700000111",
      expectedSalary: KES(250_000),
    },
    {
      ownerId: "u-eng-mercy",
      handle: EMPLOYERS_HANDLE,
      name: "Mercy Njeri",
      avatarUrl: null,
      headline: "Water engineer, networks and treatment",
      discipline: "Civil",
      subDiscipline: "Water",
      yearsExperience: 8,
      location: "Kisumu",
      availability: "Three months notice",
      bio: "I model and extend water networks and help towns cut losses.",
      skills: ["Network modelling", "Process design", "GIS"],
      software: ["EPANET", "WaterGEMS", "QGIS"],
      experiences: [{ title: "Senior Water Engineer", employer: "Maji Works", location: "Kisumu", start: "2018-04-02T00:00:00Z", end: null, summary: null }],
      education: [{ institution: "Lakeside University", qualification: "MSc", field: "Water Engineering", year: 2017 }],
      certifications: [],
      portfolio: [],
      registration: { body: "EBK", number: "A-8810", verified: true },
      visibility: "employers",
      privacy: { ...OFF, showEmail: true },
      email: "mercy.njeri@example.com",
      phone: "+254700000112",
      expectedSalary: KES(300_000),
    },
    {
      ownerId: "u-eng-james",
      handle: HIDDEN_HANDLE,
      name: "James Mwangi",
      avatarUrl: null,
      headline: "Mechanical maintenance engineer",
      discipline: "Mechanical",
      subDiscipline: "Rolling stock",
      yearsExperience: 10,
      location: "Nakuru",
      availability: null,
      bio: null,
      skills: ["Reliability", "Maintenance planning"],
      software: ["SolidWorks"],
      experiences: [{ title: "Maintenance Engineer", employer: "Tembo Rail", location: "Nakuru", start: "2016-01-04T00:00:00Z", end: null, summary: null }],
      education: [],
      certifications: [],
      portfolio: [],
      registration: null,
      visibility: "hidden",
      privacy: { ...ON },
      email: "james.mwangi@example.com",
      phone: "+254700000113",
      expectedSalary: KES(280_000),
    },
    {
      ownerId: "u-eng-kevin",
      handle: "kevin-odhiambo",
      name: "Kevin Odhiambo",
      avatarUrl: null,
      headline: "Backend engineer, Python",
      discipline: "Software",
      subDiscipline: null,
      yearsExperience: 3,
      location: "Remote",
      availability: "Available now",
      bio: "I build APIs and data pipelines for tools used by engineers in the field.",
      skills: ["Python", "PostgreSQL", "APIs"],
      software: ["Docker", "Git"],
      experiences: [{ title: "Backend Engineer", employer: "Nyota Labs", location: "Remote", start: "2023-05-15T00:00:00Z", end: null, summary: null }],
      education: [{ institution: "Highlands University of Technology", qualification: "BSc", field: "Computer Science", year: 2022 }],
      certifications: [],
      portfolio: [],
      registration: null,
      visibility: "public",
      privacy: { ...OFF, showEmployer: true },
      email: "kevin.odhiambo@example.com",
      phone: "+254700000114",
      expectedSalary: KES(260_000),
    },
  ];
}
