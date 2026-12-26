"use client";

/** A section's heading with its sort choice beside it: a few small words that open the phone's own picker. */
export default function SortBy<T extends string>({ title, options, value, onChange }: { title: string; options: Record<T, string>; value: T; onChange: (v: T) => void }) {
  return (
    <div className="sorthead">
      <h2>{title}</h2>
      <label className="sortby">
        <span aria-hidden="true">{options[value]}</span>
        <select aria-label={`Sort ${title.replace(/ · .*/, "").toLowerCase()}`} value={value} onChange={(e) => onChange(e.target.value as T)}>
          {(Object.keys(options) as T[]).map((k) => <option key={k} value={k}>{options[k]}</option>)}
        </select>
      </label>
    </div>
  );
}
