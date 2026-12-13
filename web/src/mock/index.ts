import "server-only";
import type { Services } from "@/contracts/services";
import type { ScenarioFlag } from "./scenarios";
import { MockAdminService } from "./services/admin";
import { MockApplicationService } from "./services/applications";
import { MockAuthService } from "./services/auth";
import { MockEmployerService } from "./services/employers";
import { MockJobService } from "./services/jobs";
import { MockMessagingService } from "./services/messaging";
import { MockNotificationService } from "./services/notifications";
import { MockPlanService } from "./services/plans";
import { MockProfileService } from "./services/profiles";
import { MockUploadService } from "./services/uploads";

export type MockContext = { flags: ReadonlySet<ScenarioFlag>; now: () => Date };

export function createMockServices(ctx: MockContext): Services {
  return {
    auth: new MockAuthService(ctx),
    jobs: new MockJobService(ctx),
    applications: new MockApplicationService(ctx),
    profiles: new MockProfileService(ctx),
    employers: new MockEmployerService(ctx),
    messaging: new MockMessagingService(ctx),
    notifications: new MockNotificationService(ctx),
    uploads: new MockUploadService(ctx),
    plans: new MockPlanService(ctx),
    admin: new MockAdminService(ctx),
  };
}
