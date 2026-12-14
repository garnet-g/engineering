import type { Metadata } from "next";
import { ErrorPanel } from "@/components/layout/ErrorPanel";
import { Button } from "@/components/ui/Button";
import { href } from "@/lib/routes";

export const metadata: Metadata = { title: "Too many requests", robots: { index: false, follow: false } };

/** 429. The middleware serves this path with status 429 and a Retry-After header. */
export default function TooManyRequestsPage() {
  return (
    <ErrorPanel
      code="Error 429"
      title="Too many requests"
      actions={
        <Button href={href("home.index")} variant="secondary">
          Home
        </Button>
      }
    >
      <p>You have tried that too many times in a short while. Wait a minute, then try again.</p>
    </ErrorPanel>
  );
}
