"use client";
import { useState } from "react";
import { NoLink, SourceLink } from "@/components/SourceLink";
import { FIELDS, GROUPS, SOURCE_LABEL, STATUS_HELP, STATUS_LABEL } from "@/lib/catalog";
import type { FieldDef, FieldValue } from "@/lib/types";

function fmt(def: FieldDef, f: FieldValue): string {
  if (f.status === "missing") return "Not found yet";
  if (f.status === "no_public_source") return "No public source";
  if (f.status === "blocked") return "Source not open yet";
  if (f.value == null) return "—";
  if (def.id === "debt_total" && f.value === 0) return "None on record";
  if (def.unit === "count") return String(f.value);
  const m = (v: number) =>
    v >= 1e6 ? "$" + (v / 1e6).toFixed(2).replace(/\.?0+$/, "") + "M" : v >= 1e3 ? "$" + Math.round(v / 1e3) + "K" : "$" + v;
  const base = (f.minimum ? "at least " : "") + m(f.value);
  return def.unit === "usd_per_year" ? base + "/yr" : base;
}

function Row({ def, f, fy }: { def: FieldDef; f: FieldValue; fy: number }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ marginBottom: 8 }}>
      <button className="fieldrow" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>
          {def.label}
          {def.required ? "" : <span className="muted small"> · optional</span>}
          {f.status !== "missing" && f.status !== "blocked" && f.status !== "no_public_source" && <span className="muted small"> · {f.year ?? fy}{f.planned ? " budget" : ""}</span>}
        </span>
        <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
          {f.status !== "missing" && f.status !== "no_public_source" && f.status !== "blocked" && <span className={`v s-${f.status}`}>{fmt(def, f)}</span>}
          <span className={`pill s-${f.status}`}>{STATUS_LABEL[f.status]}</span>
          <span className="chev">›</span>
        </span>
      </button>
      {open && (
        <div className="fielddetail">
          <p style={{ marginTop: 0 }}>{def.help}</p>
          <p className="small muted"><b>{STATUS_LABEL[f.status]}:</b> {STATUS_HELP[f.status]}</p>
          <p className="small">Year: {f.year ?? fy}{f.year == null ? " (the report's main year)" : ""}</p>
          {f.low != null && f.high != null && (
            <p className="small">Range: ${f.low.toLocaleString()} to ${f.high.toLocaleString()}</p>
          )}
          {f.method && <p className="small"><b>How it was estimated:</b> {f.method}</p>}
          {f.own_photo && <p className="small"><b>No link for this one:</b> it was counted from a contributor&apos;s own photo. Photos are never uploaded or shown here.</p>}
          {f.minimum && <p className="small"><b>Partial figure:</b> only part of this total was found, so the real figure is higher.</p>}
          {f.planned && <p className="small"><b>Budget figure:</b> what the church planned, not what it ended up with.</p>}
          {f.note && <p className="small"><b>Note:</b> {f.note}</p>}
          {f.blocked_url && <p className="small"><b>Source not used yet:</b> <a href={f.blocked_url} target="_blank" rel="noopener noreferrer nofollow">{f.blocked_url}</a></p>}
          {f.sources && f.sources.length > 0 && (
            <>
              <b className="small">Sources</b>
              <ul className="small">
                {f.sources.map((s, i) => (
                  <li key={i}>
                    <SourceLink s={s} />
                    <span className="muted"> · {SOURCE_LABEL[s.type] ?? s.type} · checked {s.accessed}</span>
                    {s.archive_url && <> · <a href={s.archive_url} target="_blank" rel="noopener noreferrer nofollow">archived copy</a></>}
                    {s.quote && <div className="muted">“{s.quote}”</div>}
                  </li>
                ))}
              </ul>
              <NoLink sources={f.sources} />
            </>
          )}
          {(f.status === "missing" || f.status === "blocked") && <p className="small"><b>Where to look:</b> {def.where}</p>}
        </div>
      )}
    </div>
  );
}

function Group({ g, fields, fy }: { g: (typeof GROUPS)[number]; fields: Record<string, FieldValue>; fy: number }) {
  const [more, setMore] = useState(false);
  const defs = FIELDS.filter((d) => d.group === g.id);
  const isHidden = (d: FieldDef) => !d.required && (fields[d.id]?.status ?? "missing") === "missing";
  const hidden = defs.filter(isHidden);
  return (
    <section>
      <h2>{g.label}</h2>
      <p className="small muted" style={{ marginTop: 0 }}>{g.blurb}</p>
      {defs.filter((d) => more || !isHidden(d)).map((d) => (
        <Row key={d.id} def={d} f={fields[d.id] ?? { status: "missing" }} fy={fy} />
      ))}
      {hidden.length > 0 && !more && (
        <button className="btn ghost" style={{ fontSize: "0.82rem", padding: "4px 12px" }} onClick={() => setMore(true)}>
          + {hidden.length} optional {hidden.length === 1 ? "figure" : "figures"} not found yet
        </button>
      )}
    </section>
  );
}

export default function FieldList({ fields, fiscalYear }: { fields: Record<string, FieldValue>; fiscalYear: number }) {
  return (
    <>
      {GROUPS.map((g) => (
        <Group key={g.id} g={g} fields={fields} fy={fiscalYear} />
      ))}
    </>
  );
}
