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

/** Thrown by every mock service method under the `server_error` scenario. */
export class ScenarioServerError extends Error {
  constructor() {
    super("Mock services are failing on purpose (server_error scenario)");
    this.name = "ScenarioServerError";
  }
}

/** A copy of `svc` whose every method rejects, so pages render their error state. */
function failing<T extends object>(svc: T): T {
  return new Proxy(svc, {
    get(target, prop, receiver) {
      const v = Reflect.get(target, prop, receiver);
      return typeof v === "function" ? () => Promise.reject(new ScenarioServerError()) : v;
    },
  });
}

export function createMockServices(ctx: MockContext): Services {
  const services = build(ctx);
  if (!ctx.flags.has("server_error")) return services;
  return Object.fromEntries(Object.entries(services).map(([k, v]) => [k, failing(v)])) as Services;
}

function build(ctx: MockContext): Services {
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
