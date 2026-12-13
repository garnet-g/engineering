import type { NextConfig } from "next";

// Hosts (besides our own) allowed to post Server Actions: env ALLOWED_ORIGINS, comma separated, empty by default.
const allowedOrigins = (process.env.ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  // Playwright's own dev server builds into .next-e2e so it never shares .next with `npm run dev`.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: { serverActions: { allowedOrigins } },
};

export default nextConfig;
