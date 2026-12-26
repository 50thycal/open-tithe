"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { foundText, money, STAGE_LABEL } from "@/lib/metrics";
import { STATES } from "@/lib/states";
import { STAGE_COLOR, type ChurchSummary } from "@/lib/summary";

type Sort = "found" | "name" | "in" | "out";
// Each way to sort: its label, and what the arrow means in both directions.
const SORTS: Record<Sort, { label: string; down: string; up: string }> = {
  found: { label: "Figures found", down: "most figures first", up: "fewest figures first" },
  name: { label: "Name", down: "Z to A", up: "A to Z" },
  in: { label: "Money in", down: "highest first", up: "lowest first" },
  out: { label: "Money out", down: "highest first", up: "lowest first" },
};

const amount = (c: ChurchSummary, s: Sort) => (s === "in" ? c.income : c.spending);

/** The figure being sorted by, with the same labels its church page gives it. */
function amountText(c: ChurchSummary, s: "in" | "out"): string {
  const v = amount(c, s);
  if (v == null) return "no figure yet";
  const [min, planned, year] = s === "in" ? [c.income_minimum, c.income_planned, c.income_year] : [c.spending_minimum, c.spending_planned, c.spending_year];
  return `${min ? "≥ " : ""}${money(v)} ${s === "in" ? "in" : "spent"} · ${year}${planned ? " budget" : ""}${s === "in" && c.income_giving_only ? ", giving only" : ""}`;
}

export default function ProgressList({ churches }: { churches: ChurchSummary[] }) {
  const [region, setRegion] = useState("");
  const [sort, setSort] = useState<Sort>("found");
  const [down, setDown] = useState(true);
  const byMoney = sort === "in" || sort === "out";
  const regions = useMemo(() => [...new Set(churches.map((c) => c.region))].sort((a, b) => (STATES[a] ?? a).localeCompare(STATES[b] ?? b)), [churches]);
  const list = useMemo(() => {
    const dir = down ? -1 : 1;
    return churches.filter((c) => !region || c.region === region).sort((a, b) => {
      const name = a.name.localeCompare(b.name);
      if (sort === "name") return name * dir;
      if (sort === "found") return (a.figures_found - b.figures_found) * dir || name;
      // An unknown amount isn't zero, so it goes last whichever way the list runs.
      const [x, y] = [amount(a, sort), amount(b, sort)];
      if (x == null || y == null) return x === y ? name : x == null ? 1 : -1;
      return (x - y) * dir || name;
    });
  }, [churches, region, sort, down]);
  const unknown = byMoney ? list.filter((c) => amount(c, sort) == null).length : 0;
  const order = SORTS[sort][down ? "down" : "up"];

  return (
    <>
      <div className="sortbar">
        <label>State<select value={region} onChange={(e) => setRegion(e.target.value)}>
          <option value="">All states</option>
          {regions.map((r) => <option key={r} value={r}>{STATES[r] ?? r}</option>)}
        </select></label>
        <label>Sort by<select value={sort} onChange={(e) => { const s = e.target.value as Sort; setSort(s); setDown(s !== "name"); }}>
          {(Object.keys(SORTS) as Sort[]).map((s) => <option key={s} value={s}>{SORTS[s].label}</option>)}
        </select></label>
        <button className="flip" onClick={() => setDown(!down)} aria-label={`Order: ${order}. Tap to reverse.`} title={order}>{down ? "↓" : "↑"}</button>
      </div>
      <p className="small muted" role="status">
        {region ? `${list.length} of ${churches.length} churches` : `${list.length} churches`}, {order}
        {unknown > 0 ? `. ${unknown} without a figure ${unknown === 1 ? "comes" : "come"} last` : ""}
      </p>
      {list.map((c) => (
        <Link key={c.slug} href={`/church/${c.slug}`} className="row">
          <div className="top">
            <strong>{c.name}</strong>
            <span className="small" style={{ color: STAGE_COLOR[c.stage], fontWeight: 600 }}>{STAGE_LABEL[c.stage]}</span>
          </div>
          <div className="small muted">{c.city}, {c.region}</div>
          {byMoney && <div className={amount(c, sort) == null ? "small muted" : "small"} style={{ marginTop: 4, fontWeight: amount(c, sort) == null ? 400 : 600 }}>{amountText(c, sort)}</div>}
          <div className="bar" style={{ margin: "8px 0 4px" }}><i style={{ width: `${Math.round((c.figures_found / c.figures_total) * 100)}%` }} /></div>
          <div className="small muted">{foundText(c.figures_found, c.figures_total)}</div>
        </Link>
      ))}
    </>
  );
}
