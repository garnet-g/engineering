/* eslint-disable @typescript-eslint/no-empty-object-type -- interfaces are intentionally empty until later tasks add methods */
/* Service interfaces. Methods are added by later tasks; each gets a doc comment, a mock, an http
   implementation and a row in endpoints.ts. */
export interface AuthService {}
export interface JobService {}
export interface ApplicationService {}
export interface ProfileService {}
export interface EmployerService {}
export interface MessagingService {}
export interface NotificationService {}
export interface UploadService {}
export interface PlanService {}
export interface AdminService {}

export type Services = {
  auth: AuthService;
  jobs: JobService;
  applications: ApplicationService;
  profiles: ProfileService;
  employers: EmployerService;
  messaging: MessagingService;
  notifications: NotificationService;
  uploads: UploadService;
  plans: PlanService;
  admin: AdminService;
};
