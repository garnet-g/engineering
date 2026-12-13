import type { ApplicationService } from "@/contracts/services";
import type { HttpConfig } from "../index";

export class HttpApplicationService implements ApplicationService {
  constructor(protected readonly cfg: HttpConfig) {}
}
