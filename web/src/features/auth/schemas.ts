import { z } from "zod";
import { DISCIPLINES, type Discipline } from "@/contracts/jobs";

import { PASSWORD_MAX, PASSWORD_MIN } from "./constants";

export { HONEYPOT, PASSWORD_HINT, PASSWORD_MAX, PASSWORD_MIN } from "./constants";

/** Email and reset links carry a random token; anything else is not worth asking the backend about. */
const TOKEN = /^[A-Za-z0-9_-]{16,256}$/;

export function isTokenShaped(v: unknown): v is string {
  return typeof v === "string" && TOKEN.test(v);
}

const text = (min: number, max: number, tooShort: string, tooLong: string) => z.string({ error: tooShort }).trim().min(min, tooShort).max(max, tooLong);

const email = z
  .string({ error: "Enter your email address." })
  .trim()
  .min(1, "Enter your email address.")
  .max(254, "Email addresses are at most 254 characters.")
  .pipe(z.email("Enter a valid email address, like name@example.com."));

const PHONE_MSG = "Enter a phone number, like +254 712 345 678.";

/** Phone numbers as digits with a leading "+": spaces, dashes, dots and brackets dropped; Kenyan 07.. and 254.. become +254... */
export function normalisePhone(raw: string): string {
  const v = raw.replace(/[\s().-]/g, "");
  if (/^0\d{9}$/.test(v)) return `+254${v.slice(1)}`;
  if (/^254\d{9}$/.test(v)) return `+${v}`;
  return v;
}

const phone = z
  .string({ error: PHONE_MSG })
  .trim()
  .transform(normalisePhone)
  .pipe(z.string().regex(/^\+?\d{9,15}$/, PHONE_MSG));

const newPassword = z
  .string({ error: `Use at least ${PASSWORD_MIN} characters.` })
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .max(PASSWORD_MAX, `Use at most ${PASSWORD_MAX} characters.`);

const terms = z.literal("1", { error: "Accept the terms of use and the privacy policy to continue." });

const discipline = z.enum(Object.keys(DISCIPLINES) as [Discipline, ...Discipline[]], { error: "Choose your discipline." });

export const identifierSchema = z
  .string({ error: "Enter your email address or phone number." })
  .trim()
  .min(1, "Enter your email address or phone number.")
  .max(254, "Enter your email address or phone number.");

export const loginSchema = z.object({
  identifier: identifierSchema,
  password: z.string({ error: "Enter your password." }).min(1, "Enter your password."),
});

export const forgotSchema = z.object({ identifier: identifierSchema });

export const codeSchema = z.object({
  code: z.string({ error: "Enter the 6-digit code." }).trim().regex(/^\d{6}$/, "Enter the 6-digit code."),
});

export const recoverySchema = z.object({
  code: z
    .string({ error: "Enter one of your recovery codes." })
    .trim()
    .regex(/^[A-Za-z0-9]{4,10}-?[A-Za-z0-9]{4,10}$/, "Enter one of your recovery codes, like ABCD-1234."),
});

export const registerEngineerSchema = z.object({
  name: text(2, 80, "Enter your full name.", "Keep your name to 80 characters."),
  email,
  phone,
  discipline,
  password: newPassword,
  terms,
});

export const registerEmployerSchema = z.object({
  contactName: text(2, 80, "Enter your full name.", "Keep your name to 80 characters."),
  email,
  phone,
  companyName: text(2, 120, "Enter your company's name.", "Keep the company name to 120 characters."),
  registrationNumber: text(2, 40, "Enter the company registration number.", "Registration numbers are at most 40 characters.").pipe(
    z.string().regex(/^[A-Za-z0-9][A-Za-z0-9 /.-]*$/, "Use letters, numbers, spaces, dots, dashes and slashes only."),
  ),
  password: newPassword,
  terms,
});

export const completeSchema = z.object({
  role: z.enum(["engineer", "employer"], { error: "Choose engineer or employer." }),
  terms,
});

export const resetSchema = z
  .object({ password: newPassword, confirm: z.string({ error: "Type the new password again." }) })
  .refine((v) => v.password === v.confirm, { message: "The two passwords do not match.", path: ["confirm"] });
