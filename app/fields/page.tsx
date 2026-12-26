import { FIELDS, GROUPS } from "@/lib/catalog";

export const metadata = { title: "Field list — OpenTithe" };

// Web-page copy of /fields.json for AI browsers that won't open JSON files.
export default function FieldsPage() {
  return (
    <main className="wrap" style={{ maxWidth: 900 }}>
      <h1>OpenTithe field list</h1>
      <p className="small muted">Machine-readable copy: <a href="/fields.json" target="_blank" rel="noopener noreferrer">/fields.json</a>. Use these ids as the keys of &quot;fields&quot; in a report.</p>
      {GROUPS.map((g) => (
        <section key={g.id}>
          <h2>{g.label}</h2>
          <ul>
            {FIELDS.filter((f) => f.group === g.id).map((f) => (
              <li key={f.id} style={{ marginBottom: 8 }}>
                <code>{f.id}</code> — {f.label} ({f.unit === "usd_per_year" ? "USD per year" : f.unit === "usd" ? "USD" : "count"}{f.required ? ", required" : ", optional"})
                <div className="small">{f.help}</div>
                <div className="small muted">Where to look: {f.where}</div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
