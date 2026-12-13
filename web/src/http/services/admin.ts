import type { AdminService } from "@/contracts/services";
import type { HttpConfig } from "../index";

export class HttpAdminService implements AdminService {
  constructor(protected readonly cfg: HttpConfig) {}
}
