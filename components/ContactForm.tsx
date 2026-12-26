"use client";
import { useState } from "react";
import { call, useAct, useMe } from "./api";

const TOPICS: [string, string][] = [["question", "I have a question"], ["church", "I'm from a church listed here"], ["correction", "A figure is wrong"], ["other", "Something else"]];

export default function ContactForm({ churches, church, topic }: { churches: { slug: string; name: string }[]; church: string; topic: string }) {
  const me = useMe();
  const [t, setT] = useState(TOPICS.some(([k]) => k === topic) ? topic : "question");
  const [c, setC] = useState(churches.some((x) => x.slug === church) ? church : "");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [trap, setTrap] = useState("");
  const [sent, setSent] = useState(false);
  const { busy, error, act } = useAct();
  if (me?.mode === "off") return <p className="card">Messages aren&apos;t switched on yet.</p>;
  if (sent) return <div className="card" role="status"><p className="ok-msg" style={{ margin: 0 }}>Sent. Thank you.</p></div>;
  return (
    <form className="card form" onSubmit={(e) => { e.preventDefault(); act(async () => { await call("contact", { topic: t, church: c, name, email, message, company: trap }); setSent(true); }); }}>
      <label>What is this about?<select value={t} onChange={(e) => setT(e.target.value)}>{TOPICS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      {t !== "question" && t !== "other" && <label>Which church?<select value={c} onChange={(e) => setC(e.target.value)}><option value="">Pick one</option>{churches.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}</select></label>}
      <label>Message<textarea className="prose" rows={6} value={message} onChange={(e) => setMessage(e.target.value)} required minLength={10} maxLength={5000} placeholder={t === "correction" ? "Which figure, what it should be, and a link that shows it" : ""} /></label>
      <label>Your email<span className="muted small"> · only if you want an answer</span><input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} /></label>
      <label>Your name<span className="muted small"> · optional</span><input type="text" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} /></label>
      <input className="trap" tabIndex={-1} aria-hidden="true" autoComplete="off" name="company" value={trap} onChange={(e) => setTrap(e.target.value)} />
      <button className="btn" disabled={busy}>{busy ? "Sending…" : "Send"}</button>
      {error && <p className="err-msg" role="alert">{error}</p>}
      <p className="small muted" style={{ margin: 0 }}>Only volunteer reviewers see this. It&apos;s never shown on the site.</p>
    </form>
  );
}
