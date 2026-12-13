import type { UploadService } from "@/contracts/services";
import type { MockContext } from "../index";

export class MockUploadService implements UploadService {
  constructor(protected readonly ctx: MockContext) {}
}
