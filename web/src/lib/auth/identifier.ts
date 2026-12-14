// Framework-free: used by the auth schemas and the per-identifier limits.

/** Phone numbers as digits with a leading "+": spaces, dashes, dots and brackets dropped; Kenyan 07.. and 254.. become +254... */
export function normalisePhone(raw: string): string {
  const v = raw.replace(/[\s().-]/g, "");
  if (/^0\d{9}$/.test(v)) return `+254${v.slice(1)}`;
  if (/^254\d{9}$/.test(v)) return `+${v}`;
  return v;
}

/** An email address or phone number as one key: trimmed and lower-cased; phone spellings collapse to one form. */
export function normaliseIdentifier(raw: string): string {
  const v = raw.trim().toLowerCase();
  return /^\+?[\d\s().-]+$/.test(v) ? normalisePhone(v) : v;
}
