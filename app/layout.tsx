import "./globals.css";
import Nav from "@/components/Nav";
import Link from "next/link";
import type { Metadata, Viewport } from "next";
import { SITE_URL } from "@/lib/data";
import { sharing } from "@/lib/og";

// A test copy points at its own pictures, so what a shared link will show can be checked there.
const base = process.env.VERCEL_ENV === "preview" && process.env.VERCEL_BRANCH_URL ? `https://${process.env.VERCEL_BRANCH_URL}` : SITE_URL;

export const metadata: Metadata = {
  metadataBase: new URL(base),
  ...sharing("/og", "OpenTithe: money that serves the public good should be public knowledge"),
  title: "OpenTithe — an experiment in church money transparency",
  description:
    "A free, open source tool for seeing where church money goes. Volunteers and their AIs piece together estimates from public sources, and every figure shows where it came from.",
  applicationName: "OpenTithe",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/favicon.ico", sizes: "48x48" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "OpenTithe", statusBarStyle: "default" },
};

export const viewport: Viewport = { themeColor: "#2f5d50", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Nav />
        <Link href="/about#estimates" className="notice">
          <span><b>An experiment.</b> Every figure here is an estimate.</span> <span className="more">Why ›</span>
        </Link>
        {children}
      </body>
    </html>
  );
}
