import type { ProfileService } from "@/contracts/services";
import type { HttpConfig } from "../index";

export class HttpProfileService implements ProfileService {
  constructor(protected readonly cfg: HttpConfig) {}
}
