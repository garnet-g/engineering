/** Contact form topics. `report` is a report about a job listing and carries the job's slug. */
export const CONTACT_TOPICS = {
  general: "General question",
  account: "My account",
  employer: "Hiring on Engineers Co",
  report: "Report a job listing",
} as const;

export type ContactTopic = keyof typeof CONTACT_TOPICS;

export function isContactTopic(v: unknown): v is ContactTopic {
  return typeof v === "string" && Object.prototype.hasOwnProperty.call(CONTACT_TOPICS, v);
}

/** A message from the contact form, already validated. `job` is a job slug (reports) or null. */
export type ContactMessage = {
  name: string;
  email: string;
  topic: ContactTopic;
  job: string | null;
  message: string;
  /** The signed-in user who sent it, or null. */
  userId: string | null;
};

/** Contact form honeypot field: hidden, so people never fill it; bots that fill every field give themselves away. The name matches no autofill hint, so browsers and password managers leave it empty. */
export const HONEYPOT = "company_url_confirm";
