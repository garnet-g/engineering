import { z } from "zod";
import { isContactTopic, type ContactTopic } from "@/contracts/site";

/** Job slugs as the routes make them: lower-case words joined by hyphens. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const MAX_SLUG = 200;

export function isJobSlug(v: unknown): v is string {
  return typeof v === "string" && v.length <= MAX_SLUG && SLUG.test(v);
}

/** A query value or form field as a topic: anything unknown (or repeated) is "general". */
export function topicFrom(v: unknown): ContactTopic {
  const one = Array.isArray(v) ? undefined : v;
  return isContactTopic(one) ? one : "general";
}

const text = (min: number, max: number, tooShort: string, tooLong: string) =>
  z.string({ error: tooShort }).trim().min(min, tooShort).max(max, tooLong);

export const contactSchema = z.object({
  name: text(2, 80, "Enter your name (at least 2 characters).", "Keep your name to 80 characters."),
  email: z
    .string({ error: "Enter your email address." })
    .trim()
    .max(254, "Email addresses are at most 254 characters.")
    .pipe(z.email("Enter a valid email address, like name@example.com.")),
  message: text(10, 2000, "Write a message of at least 10 characters.", "Keep your message to 2,000 characters."),
});

export type ContactInput = z.infer<typeof contactSchema>;
