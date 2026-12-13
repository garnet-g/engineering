import type { EmployerService } from "@/contracts/services";
import type { HttpConfig } from "../index";

export class HttpEmployerService implements EmployerService {
  constructor(protected readonly cfg: HttpConfig) {}
}
