/** @type {import('next').NextConfig} */
const nextConfig = {
  // The in-memory database is only for preview links; the live site never ships it.
  serverExternalPackages: ["pg", "@electric-sql/pglite", "nodemailer", "imapflow", "mailparser"],
  outputFileTracingIncludes: process.env.VERCEL_ENV === "production" ? {} : { "/*": ["./node_modules/@electric-sql/pglite/dist/**/*"] },
  outputFileTracingExcludes: process.env.VERCEL_ENV === "production" ? { "/*": ["./node_modules/@electric-sql/pglite/**/*"] } : {},
  async headers() {
    return [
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
