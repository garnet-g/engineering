import "server-only";
import type { InterviewMode, InterviewStatus } from "@/contracts/messaging";
import type { MessagingService } from "@/contracts/services";
import { mockNow } from "../clock";
import { SEED_INTERVIEWS, SEED_THREADS } from "../fixtures/engineer";
import type { MockContext } from "../index";
import { registerSeed, type Store } from "../store";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** An interview as the store keeps it; the page's Interview is built with the application's job. */
export type StoredInterview = {
  id: string;
  applicationId: string;
  scheduledAt: string;
  mode: InterviewMode;
  linkOrPlace: string | null;
  status: InterviewStatus;
};

/** A conversation's summary as the store keeps it, for its engineer. The messaging task adds the messages. */
export type StoredThread = { id: string; userId: string; applicationId: string | null; with: string; lastMessage: string; lastAt: string; unread: number };

registerSeed("messaging", (s) => {
  const now = mockNow();
  s.data["interviews"] = SEED_INTERVIEWS.map((i): StoredInterview => {
    const day = new Date(now.getTime() + i.inDays * DAY);
    day.setUTCHours(i.utcHour, 0, 0, 0);
    return { id: i.id, applicationId: i.applicationId, scheduledAt: day.toISOString(), mode: i.mode, linkOrPlace: i.linkOrPlace, status: i.status };
  });
  s.data["threads"] = SEED_THREADS.map(
    (t): StoredThread => ({
      id: t.id,
      userId: t.userId,
      applicationId: t.applicationId,
      with: t.with,
      lastMessage: t.lastMessage,
      lastAt: new Date(now.getTime() - t.hoursAgo * HOUR).toISOString(),
      unread: t.unread,
    }),
  );
});

/** Every stored interview (shared, mutable). For mock services and tests only. */
export function interviewsInStore(s: Store): StoredInterview[] {
  return s.data["interviews"] as StoredInterview[];
}

/** Every stored conversation summary (shared, mutable). For mock services and tests only. */
export function threadsInStore(s: Store): StoredThread[] {
  return s.data["threads"] as StoredThread[];
}

export class MockMessagingService implements MessagingService {
  constructor(protected readonly ctx: MockContext) {}
}
