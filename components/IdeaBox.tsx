"use client";
import { useState } from "react";
import { call, day, useAct, useLoad, useMe } from "./api";

export interface Idea { id: string; title: string; detail: string | null; created_at: string; username: string | null }

export default function IdeaBox({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const { data, error } = useLoad<{ ideas: Idea[] }>(me && me.mode !== "off" ? "ideas" : null);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  const [named, setNamed] = useState(false);
  const [trap, setTrap] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, error: actError, act } = useAct();
  if (me?.mode === "off") return <p className="card">Suggestions aren&apos;t switched on yet.</p>;
  return (
    <>
      {sent ? (
        <div className="card" role="status">
          <p className="ok-msg" style={{ marginTop: 0 }}>Sent. Thank you. A person reads it before it shows here.</p>
          <button className="btn ghost" onClick={() => { setSent(false); setTitle(""); setDetail(""); }}>Suggest another</button>
        </div>
      ) : (
        <form className="card form" onSubmit={(e) => { e.preventDefault(); act(async () => { await call("ideas/add", { title, detail, show_name: named, company: trap }); setSent(true); }); }}>
          <label>Your idea in one line<input type="text" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={5} maxLength={120} autoComplete="off" /></label>
          <label>More detail<span className="muted small"> · optional</span><textarea className="prose" rows={4} value={detail} onChange={(e) => setDetail(e.target.value)} maxLength={2000} placeholder="What it would help you do" /></label>
          {me?.user && <label className="tick"><input type="checkbox" checked={named} onChange={(e) => setNamed(e.target.checked)} /> Show my username with it</label>}
          <input className="trap" tabIndex={-1} aria-hidden="true" autoComplete="off" name="company" value={trap} onChange={(e) => setTrap(e.target.value)} />
          <button className="btn" disabled={busy}>{busy ? "Sending…" : "Send"}</button>
          {actError && <p className="err-msg" role="alert">{actError}</p>}
        </form>
      )}
      {children}
      <h2>Suggested so far{data?.ideas.length ? ` · ${data.ideas.length}` : ""}</h2>
      {error && <p className="err-msg">{error}</p>}
      {!data && !error && <p className="muted small">Loading…</p>}
      {data?.ideas.length === 0 && <p className="card">Nothing here yet. Send the first one.</p>}
      {data?.ideas.map((i) => (
        <details key={i.id} className="nest">
          <summary><span style={{ overflowWrap: "anywhere", minWidth: 0 }}>{i.title}</span></summary>
          <div className="small">
            {i.detail && <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{i.detail}</p>}
            <p className="muted">{i.username ? `${i.username} · ` : ""}{day(i.created_at)}</p>
          </div>
        </details>
      ))}
    </>
  );
}
