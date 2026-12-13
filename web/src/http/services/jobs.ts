import type { JobService } from "@/contracts/services";
import type { HttpConfig } from "../index";

export class HttpJobService implements JobService {
  constructor(protected readonly cfg: HttpConfig) {}
}
