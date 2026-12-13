import "server-only";
import type { Services } from "@/contracts/services";
import { HttpAdminService } from "./services/admin";
import { HttpApplicationService } from "./services/applications";
import { HttpAuthService } from "./services/auth";
import { HttpEmployerService } from "./services/employers";
import { HttpJobService } from "./services/jobs";
import { HttpMessagingService } from "./services/messaging";
import { HttpNotificationService } from "./services/notifications";
import { HttpPlanService } from "./services/plans";
import { HttpProfileService } from "./services/profiles";
import { HttpUploadService } from "./services/uploads";

export type HttpConfig = { baseUrl: string; token: string | null };

export function createHttpServices(cfg: HttpConfig): Services {
  return {
    auth: new HttpAuthService(cfg),
    jobs: new HttpJobService(cfg),
    applications: new HttpApplicationService(cfg),
    profiles: new HttpProfileService(cfg),
    employers: new HttpEmployerService(cfg),
    messaging: new HttpMessagingService(cfg),
    notifications: new HttpNotificationService(cfg),
    uploads: new HttpUploadService(cfg),
    plans: new HttpPlanService(cfg),
    admin: new HttpAdminService(cfg),
  };
}
