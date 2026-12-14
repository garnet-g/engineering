import type { Metadata } from "next";
import { ErrorPanel } from "@/components/layout/ErrorPanel";
import { Button } from "@/components/ui/Button";
import { href } from "@/lib/routes";

export const metadata: Metadata = { title: "Down for maintenance", robots: { index: false, follow: false } };

/** Maintenance. The middleware serves this path with status 503 and a Retry-After header. */
export default function MaintenancePage() {
  return (
    <ErrorPanel
      code="Error 503"
      title="Down for maintenance"
      actions={
        <Button href={href("home.index")} variant="secondary">
          Home
        </Button>
      }
    >
      <p>We are making some changes and will be back shortly. Your profile, applications and messages are safe.</p>
    </ErrorPanel>
  );
}
