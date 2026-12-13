import type { NotificationService } from "@/contracts/services";
import type { HttpConfig } from "../index";

export class HttpNotificationService implements NotificationService {
  constructor(protected readonly cfg: HttpConfig) {}
}
