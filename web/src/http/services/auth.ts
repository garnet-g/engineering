import type { AuthService } from "@/contracts/services";
import type { HttpConfig } from "../index";

export class HttpAuthService implements AuthService {
  constructor(protected readonly cfg: HttpConfig) {}
}
