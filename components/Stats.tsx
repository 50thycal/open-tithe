"use client";
import { useState } from "react";

export interface StatItem { key: string; label: string; value: string; sub: string; explain: string }

export default function Stats({ items }: { items: StatItem[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const cur = items.find((i) => i.key === open);
  return (
    <>
      <div className="stats">
        {items.map((s) => (
          <button key={s.key} className="stat" onClick={() => setOpen(open === s.key ? null : s.key)} aria-expanded={open === s.key}>
            <span className="lbl">{s.label} ⓘ</span>
            <b>{s.value}</b>
            <span className="small muted">{s.sub}</span>
          </button>
        ))}
      </div>
      {cur && (
        <div className="fielddetail" style={{ marginTop: 8, borderTop: "1px solid var(--line)", borderRadius: 10 }}>
          <b>{cur.label}</b>
          <p className="small" style={{ marginBottom: 0 }}>{cur.explain}</p>
        </div>
      )}
    </>
  );
}
