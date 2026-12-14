import "server-only";
import { z } from "zod";
import { MAX_ANSWER, MAX_COVER_LETTER } from "@/contracts/applications";
import type { JobQuestion } from "@/contracts/jobs";

/** Which CV goes with the application: the one on the profile, a new upload, or none. */
export const CV_CHOICES = ["profile", "upload", "none"] as const;
export type CvChoice = (typeof CV_CHOICES)[number];

/** The apply form (P04) for a job's questions. Answers are keyed `answers.<question id>`; others are ignored. */
export function applySchema(questions: readonly JobQuestion[]) {
  return z.object({
    cv: z.enum(CV_CHOICES, { message: "Choose which CV to send." }),
    cvKey: z.string().trim().max(64),
    coverLetter: z.string().trim().max(MAX_COVER_LETTER, `Keep the cover letter to ${MAX_COVER_LETTER.toLocaleString("en")} characters.`),
    answers: z.object(
      Object.fromEntries(
        questions.map((q) => [
          q.id,
          z
            .string()
            .trim()
            .max(MAX_ANSWER, `Keep this answer to ${MAX_ANSWER.toLocaleString("en")} characters.`)
            .refine((s) => !q.required || s.length > 0, "Answer this question."),
        ]),
      ),
    ),
  });
}
