import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { SkipLink } from "@/components/layout/SkipLink";
import { siteUrl } from "@/lib/site-url";
import "./globals.css";

const heading = localFont({
  src: "./fonts/bricolage-grotesque-latin-wght-normal.woff2",
  variable: "--font-heading",
  weight: "200 800",
  display: "swap",
});

const body = localFont({
  src: "./fonts/dm-sans-latin-wght-normal.woff2",
  variable: "--font-body",
  weight: "100 1000",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: siteUrl(),
  title: { default: "Engineers Co", template: "%s | Engineers Co" },
  description: "Engineering jobs in Kenya and across Africa, from employers we have checked.",
};

export const viewport: Viewport = {
  themeColor: "#fffdf9",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${heading.variable} ${body.variable}`}>
      <body className="bg-bg font-body text-ink antialiased">
        <SkipLink />
        {children}
      </body>
    </html>
  );
}
