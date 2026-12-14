import type { Role } from "@/contracts/auth";

/** Route names follow the base spec endpoint names. `:param` marks a path segment parameter. */
export const ROUTES = {
  "home.index": "/",
  // public
  "jobs.list": "/jobs",
  "jobs.detail": "/jobs/:slug",
  "jobs.gone": "/jobs/:slug/gone",
  "jobs.apply": "/jobs/:slug/apply",
  "jobs.apply_done": "/jobs/:slug/apply/done",
  "jobs.by_discipline": "/jobs/discipline/:discipline",
  "jobs.by_location": "/jobs/location/:location",
  "employers.directory": "/companies",
  "employers.public": "/companies/:slug",
  "profiles.public": "/engineers/:handle",
  "billing.pricing": "/pricing",
  "billing.checkout": "/billing/checkout/:plan",
  "site.about": "/about",
  "site.contact": "/contact",
  "site.terms": "/terms",
  "site.privacy": "/privacy",
  "site.help": "/help",
  "site.offline": "/offline",
  // auth
  "auth.login": "/login",
  "auth.two_factor": "/login/2fa",
  "auth.register": "/register",
  "auth.register_engineer": "/register/engineer",
  "auth.register_employer": "/register/employer",
  "auth.complete": "/register/complete",
  "auth.verify_email_pending": "/verify/email",
  "auth.verify_email": "/verify/email/:token",
  "auth.verify_phone": "/verify/phone",
  "auth.forgot": "/forgot-password",
  "auth.reset": "/reset-password/:token",
  "auth.logout": "/logout",
  "auth.oauth": "/oauth/:provider",
  // engineer area
  "engineer.dashboard": "/me",
  "profiles.overview": "/me/profile",
  "profiles.edit_step": "/me/profile/:step",
  "jobs.my_applications": "/me/applications",
  "jobs.my_application": "/me/applications/:id",
  "jobs.saved": "/me/saved",
  "jobs.alerts": "/me/alerts",
  "messaging.inbox": "/me/messages",
  "messaging.thread": "/me/messages/:id",
  "messaging.interviews": "/me/interviews",
  "notifications.center": "/me/notifications",
  "profiles.settings": "/me/settings/:tab",
  // employer area
  "employers.dashboard": "/employer",
  "employers.setup": "/employer/setup",
  "employers.company_edit": "/employer/company",
  "employers.team": "/employer/team",
  "employers.jobs": "/employer/jobs",
  "jobs.post_new": "/employer/jobs/new",
  "jobs.post_edit": "/employer/jobs/:id/edit",
  "employers.pipeline": "/employer/jobs/:id/applicants",
  "employers.application": "/employer/applications/:id",
  "employers.candidates": "/employer/candidates",
  "employers.candidate": "/employer/candidates/:handle",
  "messaging.employer_inbox": "/employer/messages",
  "messaging.employer_thread": "/employer/messages/:id",
  "messaging.employer_interviews": "/employer/interviews",
  "employers.settings": "/employer/settings/:tab",
  // admin
  "admin.dashboard": "/admin",
  "admin.verification_queue": "/admin/verification",
  "admin.verification_review": "/admin/verification/:id",
  "admin.moderation_queue": "/admin/moderation",
  "admin.moderation_review": "/admin/moderation/:id",
  "admin.users": "/admin/users",
  "admin.user": "/admin/users/:id",
  "admin.audit_log": "/admin/audit-log",
  "admin.content": "/admin/content",
  "admin.content_edit": "/admin/content/:slug",
  // dev and errors
  "dev.index": "/dev",
  "dev.styleguide": "/dev/styleguide",
  "dev.styleguide_shell": "/dev/styleguide/:shell",
  "errors.forbidden": "/forbidden",
  "errors.too_many": "/too-many-requests",
  "errors.maintenance": "/maintenance",
} as const satisfies Record<string, string>;

export type RouteName = keyof typeof ROUTES;

/** Build a path. Params are percent-encoded; a missing param throws. */
export function href(
  name: RouteName,
  params: Record<string, string | number> = {},
  query?: Record<string, string>,
): string {
  const path = ROUTES[name].replace(/:(\w+)/g, (_, key: string) => {
    const v = params[key];
    if (v === undefined || v === "") throw new Error(`Route ${name} needs param "${key}"`);
    return encodeURIComponent(String(v));
  });
  const qs = query ? new URLSearchParams(query).toString() : "";
  return qs ? `${path}?${qs}` : path;
}

export function roleDashboard(role: Role | null): string {
  switch (role) {
    case "engineer":
      return ROUTES["engineer.dashboard"];
    case "employer":
      return ROUTES["employers.dashboard"];
    case "admin":
      return ROUTES["admin.dashboard"];
    default:
      return ROUTES["home.index"];
  }
}
