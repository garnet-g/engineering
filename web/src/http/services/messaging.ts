import type { MessagingService } from "@/contracts/services";
import type { HttpConfig } from "../index";

export class HttpMessagingService implements MessagingService {
  constructor(protected readonly cfg: HttpConfig) {}
}
