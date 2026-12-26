"use client";
import { useState } from "react";
import type { Answer, Kind } from "@/lib/lookups";
import AnswerView from "./AnswerView";
import { call, day, refreshMe, useAct, useLoad } from "./api";

interface Entry {
  id: string; slug: string; church: string; title: string; kind: Kind; username: string | null; answer: Answer; created_at: string; flag: "different" | "same_place" | "new_account" | null;
  page: string | null; write_down: string | null; minutes: number | null; other: { username: string | null; answer: Answer } | null; own: boolean;
}
const FLAG = {
  different: "The two answers don't match.",
  same_place: "They match, but both came from the same internet connection today. It could be one person with two accounts.",
  new_account: "They match, but the second account is less than a day old and has no accepted work yet.",
};

function Check({ f, done }: { f: Entry; done: () => Promise<void> }) {
  const [note, setNote] = useState("");
  const [label, setLabel] = useState("");
  const { busy, error, act } = useAct();
  const go = (action: string) => act(async () => { await call("review/find", { id: f.id, action, note, label }); refreshMe(); await done(); });
  const who = (n: string | null) => n ?? "a deleted account";
  const needsLabel = f.kind === "figures" && f.answer.found;
  return (
    <details className="nest">
      <summary><span>{f.title}<span className="small muted"> · {f.church}</span></span><span className="small muted">{f.other ? "two answers" : day(f.created_at)}</span></summary>
      <div className="small">
        {f.flag && <p className="banner">{FLAG[f.flag]}</p>}
        <p>{f.page && <><a href={f.page} target="_blank" rel="noopener noreferrer nofollow">Open the site</a> · </>}<a href={`/church/${f.slug}`} target="_blank" rel="noopener noreferrer">church page</a></p>
        {f.write_down && <p className="muted">Asked for: {f.write_down}</p>}
        {f.other && <><b>First answer · {who(f.other.username)}</b><AnswerView kind={f.kind} answer={f.other.answer} /></>}
        <b>{f.other ? "Second answer" : "Answer"} · {who(f.username)}</b><AnswerView kind={f.kind} answer={f.answer} />
        {f.other ? <>
          {f.own && <p>One of these is yours, so you can only ask one more person.</p>}
          <div className="actions" style={{ margin: "10px 0 0" }}>
            {!f.own && <>
              <button className="btn sm" disabled={busy} onClick={() => go("same")}>They say the same</button>
              <button className="btn ghost sm" disabled={busy} onClick={() => go("first")}>First is right</button>
              <button className="btn ghost sm" disabled={busy} onClick={() => go("second")}>Second is right</button>
            </>}
            <button className="btn ghost sm" disabled={busy} onClick={() => go("again")}>Ask one more person</button>
          </div>
        </> : <>
          {needsLabel && <label style={{ display: "block", marginTop: 8 }}>Whose record is it?<select value={label} onChange={(e) => setLabel(e.target.value)}><option value="">Pick one</option><option value="self_reported">The church&apos;s own report</option><option value="sourced">Someone else&apos;s record</option></select></label>}
          <label style={{ display: "block", marginTop: 8 }}>Note to them<span className="muted small"> · needed if you send it back</span><textarea className="prose" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></label>
          <div className="actions" style={{ margin: "10px 0 0" }}>
            <button className="btn sm" disabled={busy || (needsLabel && !label)} onClick={() => go("accept")}>Accept it</button>
            <button className="btn ghost sm" disabled={busy || !note.trim()} onClick={() => go("return")}>Send it back</button>
          </div>
          <p className="muted">Accepting gives them the points. The answer stays hidden until a second person finds the same.</p>
        </>}
        {error && <p className="err-msg" role="alert">{error}</p>}
      </div>
    </details>
  );
}

export default function ReviewFinds({ changed }: { changed: () => void }) {
  const { data, error, reload } = useLoad<{ waiting: Entry[]; alone: Entry[] }>("review/finds");
  const { busy, error: actError, act } = useAct();
  if (error) return <p className="err-msg">{error}</p>;
  if (!data) return <p className="muted small">Loading…</p>;
  const done = async () => { await reload(); changed(); };
  return (
    <>
      {data.waiting.length === 0 && <p className="card">Nothing to check.</p>}
      {data.waiting.map((f) => <Check key={f.id} f={f} done={done} />)}
      {data.alone.length > 0 && <>
        <h2>Waiting for a second person · {data.alone.length}</h2>
        {actError && <p className="err-msg" role="alert">{actError}</p>}
        {data.alone.map((f) => (
          <details key={f.id} className="nest">
            <summary><span>{f.title}<span className="small muted"> · {f.church}</span></span></summary>
            <div className="small">
              <AnswerView kind={f.kind} answer={f.answer} />
              {f.own ? <p>This is your own answer, so it waits for someone else.</p>
                : <><button className="btn ghost sm" disabled={busy} onClick={() => act(async () => { await call("review/find", { id: f.id, action: "show" }); await done(); })}>Show it now, marked as not checked</button>
                  <p className="muted">Once it shows, nobody can check it without having seen it.</p></>}
            </div>
          </details>
        ))}
      </>}
    </>
  );
}
