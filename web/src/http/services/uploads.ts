import type { UploadService } from "@/contracts/services";
import type { HttpConfig } from "../index";

export class HttpUploadService implements UploadService {
  constructor(protected readonly cfg: HttpConfig) {}
}
