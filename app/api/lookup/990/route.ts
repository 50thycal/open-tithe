// Helper for agents that can browse but can't call APIs: searches ProPublica's
// Nonprofit Explorer (IRS Form 990 data) and returns a short, readable result.
// Data: ProPublica Nonprofit Explorer API, used under its data terms.
import { brake, ipOf, Say } from "@/lib/server/util";

const PP = "https://projects.propublica.org/nonprofits/api/v2";
const fmtEin = (e: unknown) => {
  const d = String(e ?? "").replace(/\D/g, "").padStart(9, "0");
  return `${d.slice(0, 2)}-${d.slice(2)}`;
};
const headers = { "Access-Control-Allow-Origin": "*", "Cache-Control": "public, s-maxage=86400" };

export async function GET(req: Request) {
  const u = new URL(req.url);
  const ein = (u.searchParams.get("ein") || "").replace(/\D/g, "");
  const q = (u.searchParams.get("q") || "").trim().slice(0, 120);
  const state = (u.searchParams.get("state") || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2);
  try {
    // A church takes an AI about ten lookups. Answers are kept for a day, so asking the same thing again doesn't count.
    if (ein || q) brake("990", ipOf(req), 60, 600, 600);
    if (ein) {
      if (ein.length !== 9) return Response.json({ error: "ein must be 9 digits" }, { status: 400, headers });
      const r = await fetch(`${PP}/organizations/${ein}.json`, { next: { revalidate: 86400 } });
      if (r.status === 404) return Response.json({ ein: fmtEin(ein), found: false }, { headers });
      const d = await r.json();
      return Response.json(
        {
          ein: fmtEin(ein),
          found: true,
          note: (d.filings_with_data || []).length + (d.filings_without_data || []).length === 0
            ? "Registered as tax-exempt but no Form 990 on file. Normal for a church: churches are not required to file."
            : undefined,
          name: d.organization?.name,
          city: d.organization?.city,
          state: d.organization?.state,
          ntee_code: d.organization?.ntee_code,
          filings: (d.filings_with_data || []).slice(0, 6).map((f: Record<string, unknown>) => ({
            year: f.tax_prd_yr,
            form: ["990", "990-EZ", "990-PF"][Number(f.formtype)] ?? String(f.formtype),
            total_revenue: f.totrevenue,
            total_expenses: f.totfuncexpns,
            total_assets_end: f.totassetsend,
            total_liabilities_end: f.totliabend,
            pdf_url: f.pdf_url,
          })),
          filings_without_data: (d.filings_without_data || []).slice(0, 6).map((f: Record<string, unknown>) => ({ year: f.tax_prd_yr, pdf_url: f.pdf_url })),
          source: `https://projects.propublica.org/nonprofits/organizations/${ein}`,
        },
        { headers },
      );
    }
    if (!q) return Response.json({ usage: "/api/lookup/990?q=church+name&state=TX or /api/lookup/990?ein=123456789" }, { headers });
    const p = new URLSearchParams({ q });
    if (state) p.set("state[id]", state);
    const r = await fetch(`${PP}/search.json?${p}`, { next: { revalidate: 86400 } });
    const d = await r.json();
    return Response.json(
      {
        query: q,
        state: state || null,
        total: d.total_results ?? 0,
        note: "No match is normal: most US churches are not required to file Form 990. Related entities (schools, foundations, ministries) sometimes do.",
        results: (d.organizations || []).slice(0, 15).map((o: Record<string, unknown>) => ({
          ein: fmtEin(o.ein), name: o.name, city: o.city, state: o.state, ntee_code: o.ntee_code, subsection: o.subseccd,
        })),
      },
      { headers },
    );
  } catch (e) {
    if (e instanceof Say) return Response.json({ error: e.message }, { status: e.status, headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store", "Retry-After": "600" } });
    return Response.json({ error: "lookup failed, try ProPublica directly", url: "https://projects.propublica.org/nonprofits/" }, { status: 502, headers });
  }
}
