"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import type { ChurchSummary } from "@/lib/summary";
import { STAGE_COLOR } from "@/lib/summary";
import { foundText, money, pct, STAGE_LABEL } from "@/lib/metrics";

const ChurchMap = dynamic(() => import("./ChurchMap"), { ssr: false });

export default function Explorer({ churches }: { churches: ChurchSummary[] }) {
  const [q, setQ] = useState("");
  // Tapping a pin moves its church to the top. Pointing at a row only lights up its pin:
  // moving rows under the pointer would make the list and map jump.
  const [selected, setSelected] = useState<string | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [onlyGaps, setOnlyGaps] = useState(false);
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return churches
      .filter((c) => !t || `${c.name} ${c.city} ${c.region} ${c.denomination ?? ""}`.toLowerCase().includes(t))
      .filter((c) => !onlyGaps || c.completeness < 100)
      .sort((a, b) => (a.slug === selected ? -1 : b.slug === selected ? 1 : a.name.localeCompare(b.name)));
  }, [churches, q, onlyGaps, selected]);

  return (
    <div className="explorer">
      <div className="map">
        <ChurchMap churches={list} selected={selected} hovered={hovered} onSelect={setSelected} />
        <div className="legend">
          {(Object.keys(STAGE_LABEL) as (keyof typeof STAGE_LABEL)[]).map((s) => (
            <div key={s}><span className="dot" style={{ background: STAGE_COLOR[s] }} />{STAGE_LABEL[s]}</div>
          ))}
        </div>
      </div>
      <aside className="side">
        <input type="search" aria-label="Search church, city or denomination" placeholder="Search church, city or denomination" value={q} onChange={(e) => setQ(e.target.value)} />
        <label className="small muted" style={{ display: "flex", gap: 6, margin: "8px 0 12px", alignItems: "center" }}>
          <input type="checkbox" checked={onlyGaps} onChange={(e) => setOnlyGaps(e.target.checked)} /> Only churches that still need research
        </label>
        {list.map((c) => (
          <Link key={c.slug} href={`/church/${c.slug}`} className="row" onMouseEnter={() => setHovered(c.slug)} onMouseLeave={() => setHovered(null)}>
            <div className="top">
              <strong>{c.name}</strong>
              <span className="small" style={{ color: STAGE_COLOR[c.stage], fontWeight: 600 }}>{STAGE_LABEL[c.stage]}</span>
            </div>
            <div className="small muted">{c.city}, {c.region}</div>
            <div className="bar" style={{ margin: "8px 0 4px" }}><i style={{ width: `${c.completeness}%` }} /></div>
            <div className="small muted">
              {c.completeness}% looked into · {foundText(c.figures_found, c.figures_total)}
              {c.completeness === 100 && c.checks_left > 0 ? ` · ${c.checks_left} ${c.checks_left === 1 ? "check" : "checks"} left` : ""}
              {c.income != null ? ` · ${c.income_minimum ? "≥ " : ""}${money(c.income)} in${c.income_planned ? " (planned)" : ""}` : ""}
              {c.given_share != null ? ` · ${pct(c.given_share)} given back` : ""}
            </div>
          </Link>
        ))}
        {list.length === 0 && (
          <div className="card small">
            No church matches. <Link href="/queue">Request it</Link>.
          </div>
        )}
        <div style={{ marginTop: 14 }}>
          <Link href="/queue" className="btn">Request a church</Link>
        </div>
      </aside>
    </div>
  );
}
