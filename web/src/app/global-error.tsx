"use client";

/** Last resort when the root layout itself fails: plain HTML, inline styles, no app code. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f7f1e8", color: "#1d1a16" }}>
        <main id="main" style={{ maxWidth: 520, margin: "15vh auto", padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 28 }}>Something went wrong</h1>
          <p>We could not load this page. Try again in a moment.</p>
          <p>
            <button type="button" onClick={reset} style={{ minHeight: 44, padding: "0 20px", borderRadius: 12, border: 0, background: "#c4460f", color: "#fff", fontWeight: 600 }}>
              Try again
            </button>{" "}
            {/* A full page load on purpose: the app around the router has failed. */}
            {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
            <a href="/" style={{ color: "#1d1a16" }}>
              Home
            </a>
          </p>
        </main>
      </body>
    </html>
  );
}
