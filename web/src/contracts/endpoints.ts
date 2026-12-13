import type { Role } from "./auth";
import type { Services } from "./services";

/** One REST row per service method. The http services and docs/api-endpoints.md are built from this. */
export type Endpoint = {
  service: keyof Services;
  method: string;
  http: "GET" | "POST" | "PUT" | "DELETE";
  path: string;
  auth: "none" | "user" | Role;
  request?: string;
  response: string;
};

export const ENDPOINTS: Endpoint[] = [];
