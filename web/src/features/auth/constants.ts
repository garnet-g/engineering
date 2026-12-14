// Shared by the server schemas and the client forms. No zod here: client bundles import this file.

export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 128;
/** Shown under every new-password field. */
export const PASSWORD_HINT = `At least ${PASSWORD_MIN} characters. A short sentence is easy to remember and hard to guess.`;

/** Hidden sign-up field people never see or fill (bots do). Neutral name: no autofill hint matches it. */
export const HONEYPOT = "hp_field";
