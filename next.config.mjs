// The pages run only their own scripts and talk only to this site. The one thing from outside is the map's pictures.
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tile.openstreetmap.org",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  // The in-memory database is only for preview links; the live site never ships it.
  serverExternalPackages: ["pg", "@electric-sql/pglite", "nodemailer", "imapflow", "mailparser"],
  outputFileTracingIncludes: process.env.VERCEL_ENV === "production" ? {} : { "/*": ["./node_modules/@electric-sql/pglite/dist/**/*"] },
  outputFileTracingExcludes: process.env.VERCEL_ENV === "production" ? { "/*": ["./node_modules/@electric-sql/pglite/**/*"] } : {},
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          // OpenStreetMap needs to see which site its map pictures are for. The page itself stays private.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
      {
        // Serve the agent files as plain text: some AI browsers treat text/markdown as a download.
        source: "/:file(agent.md|sources.md)",
        headers: [{ key: "Content-Type", value: "text/plain; charset=utf-8" }, { key: "Content-Disposition", value: "inline" }],
      },
      {
        source: "/:path(agent.md|sources.md|fields.json|schema/.*)",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Cache-Control", value: "public, max-age=300" },
        ],
      },
    ];
  },
};
export default nextConfig;
