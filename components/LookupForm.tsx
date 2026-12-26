"use client";
import { useState } from "react";
import { FIGURE_CHOICES, GEAR, KINDS, MAX_ROWS, type Lookup } from "@/lib/lookups";
import { call, refreshMe, useAct } from "./api";

type RowText = { what: string; amount: string; when: string; end: string };
const EMPTY: RowText = { what: "", amount: "", when: "", end: "" };
const num = (s: string) => (s.trim() === "" ? undefined : Number(s.replace(/[$,\s]/g, "")));

/** The entry form for one lookup. It asks only for what that kind of lookup can find. */
export default function LookupForm({ slug, look, second, done }: { slug: string; look: Lookup; second: boolean; done: (state: string, points: number) => void }) {
  const kind = KINDS[look.kind];
  const gear = look.kind === "gear";
  const start = { ...EMPTY, what: look.kind === "figures" && FIGURE_CHOICES.some((f) => f.id === look.field) ? look.field : "" };
  const [found, setFound] = useState<boolean | null>(null);
  const [rows, setRows] = useState<RowText[]>(gear ? GEAR.map((what) => ({ ...EMPTY, what })) : [start]);
  const [seen, setSeen] = useState("");
  const [planned, setPlanned] = useState(false);
  const [quote, setQuote] = useState("");
  const [url, setUrl] = useState(look.url);
  const [note, setNote] = useState("");
  const { busy, error, act } = useAct();
  const today = new Date().toISOString().slice(0, 10);
  const set = (i: number, k: keyof RowText, v: string) => setRows(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  return (
    <form className="form finds" onSubmit={(e) => {
      e.preventDefault();
      act(async () => {
        const sent = rows.filter((r) => !gear || r.amount.trim()).map((r) => ({ what: r.what, amount: num(r.amount), when: r.when, end: r.end }));
        const r = await call<{ state: string; points: number }>("lookups/add", { slug, lookup: look.key, found, rows: found ? sent : [], seen, planned, quote, url, note });
        if (r.points) refreshMe();
        done(r.state, r.points);
      });
    }}>
      {second && <p className="small" style={{ margin: 0 }}>One person has already answered. Do the lookup yourself; you&apos;ll see their answer once yours is in and they match.</p>}
      <fieldset className="pick2">
        <legend>What did you find?</legend>
        <label className="tick"><input type="radio" name={`found-${look.key}`} required checked={found === true} onChange={() => setFound(true)} /> {gear ? "I counted the equipment" : "I found it"}</label>
        <label className="tick"><input type="radio" name={`found-${look.key}`} checked={found === false} onChange={() => setFound(false)} /> {kind.nothing}</label>
      </fieldset>
      {found !== null && <>
        {gear && <label>Date of the visit or video<input type="date" value={seen} max={today} onChange={(e) => setSeen(e.target.value)} required={found} /></label>}
        {found && gear && <div className="counts">
          {rows.map((r, i) => <label key={r.what}>{r.what}<input type="number" inputMode="numeric" min={0} max={2000} step={1} value={r.amount} onChange={(e) => set(i, "amount", e.target.value)} /></label>)}
          <p className="small muted" style={{ margin: 0 }}>Leave one empty if you couldn&apos;t tell.</p>
        </div>}
        {found && !gear && rows.map((r, i) => (
          <fieldset key={i} className="line">
            <legend>{rows.length > 1 ? `${kind.row[0].toUpperCase()}${kind.row.slice(1)} ${i + 1}` : `The ${kind.row}`}{rows.length > 1 && <> · <button type="button" className="linkish" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button></>}</legend>
            {look.kind === "figures"
              ? <label>{kind.what}<select value={r.what} onChange={(e) => set(i, "what", e.target.value)} required><option value="">Pick one</option>{FIGURE_CHOICES.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</select></label>
              : <label>{kind.what}<input type="text" value={r.what} onChange={(e) => set(i, "what", e.target.value)} required maxLength={160} autoComplete="off" /></label>}
            {kind.amount && <label>{kind.amount}<input type="text" inputMode="decimal" pattern="[$]?[0-9][0-9,]*([.][0-9]{1,2})?" title="A plain number, like 125,000" value={r.amount} onChange={(e) => set(i, "amount", e.target.value)} required={["loans", "grants", "figures"].includes(look.kind)} autoComplete="off" /></label>}
            {kind.when && <label>{kind.when.label}{kind.when.as === "date"
              ? <input type="date" max={today} value={r.when} onChange={(e) => set(i, "when", e.target.value)} required={look.kind === "loans"} />
              : <input type="number" inputMode="numeric" min={1800} max={new Date().getFullYear() + 1} value={r.when} onChange={(e) => set(i, "when", e.target.value)} required={["figures", "grants"].includes(look.kind)} />}</label>}
            {kind.end && <label>{kind.end}<input type="date" max={today} value={r.end} onChange={(e) => set(i, "end", e.target.value)} /></label>}
          </fieldset>
        ))}
        {found && !gear && rows.length < MAX_ROWS && <button type="button" className="btn ghost sm" onClick={() => setRows([...rows, EMPTY])}>Add another {kind.row}</button>}
        {found && look.kind === "figures" && <label className="tick"><input type="checkbox" checked={planned} onChange={(e) => setPlanned(e.target.checked)} /> It&apos;s from a budget: planned, not what really happened</label>}
        {!gear && <label>{found ? "The exact line you read" : "What the page said, if anything"}<textarea className="prose" rows={2} value={quote} onChange={(e) => setQuote(e.target.value)} required={found} maxLength={500} /></label>}
        <label>{found ? "Where you found it" : "Where you looked"}<input type="url" value={url} onChange={(e) => setUrl(e.target.value)} required maxLength={300} /></label>
        <label>Note<span className="muted small"> · optional, such as the church names you searched</span><textarea className="prose" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></label>
        <p className="small muted" style={{ margin: 0 }}>Leave out anything about private people, their names included.{gear && " No photos, only counts."}</p>
        <button className="btn" disabled={busy}>{busy ? "Sending…" : "Send it"}</button>
      </>}
      {error && <p className="err-msg" role="alert">{error}</p>}
    </form>
  );
}
