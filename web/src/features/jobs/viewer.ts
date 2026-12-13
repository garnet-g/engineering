import type { CurrentUser } from "@/contracts/auth";

/**
 * Who is looking at a job, as far as saving goes: a visitor (the heart links to login), an engineer
 * (the heart saves), or anyone else signed in (no heart: only engineers save jobs).
 */
export type Viewer = "anon" | "engineer" | "other";

export function viewerOf(user: Pick<CurrentUser, "role"> | null): Viewer {
  if (!user) return "anon";
  return user.role === "engineer" ? "engineer" : "other";
}
