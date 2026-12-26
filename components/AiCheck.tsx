"use client";
import { useRef, useState } from "react";
import { ACCEPT, MAX_FILE, readCheck, type FromFile } from "@/lib/reportFile";
import type { AiCheck, Check } from "@/lib/reviewCheck";
import CopyBox from "./CopyBox";
import { call, day, useAct, useLoad } from "./api";

export const RESULT = { doesnt_match: "Doesn't match", couldnt_open: "Couldn't open", unchecked: "Not checked", matches: "Matches" } as const;
export type Verdict = keyof typeof RESULT;
/** Problems come first. */
export const ORDER = Object.keys(RESULT) as Verdict[];

export function Mark({ mark }: { mark?: Verdict }) {
  return mark ? <span className={`mark ${mark}`}>{RESULT[mark]}</span> : null;
}

/** What the AI said about one item. Its words are shown as plain text, never as links. */
export function Said({ mark, check }: { mark?: Verdict; check?: Check }) {
  if (!mark) return null;
  if (!check) return <p className={`said ${mark}`}>The AI didn&apos;t answer for this one.</p>;
  return (
    <div className={`said ${mark}`}>
      <b>AI check:</b> {check.reason || RESULT[check.result]}
      {check.line ? <div className="muted">It read: “{check.line}”</div> : check.result === "matches" ? <div className="muted">It gave no line from the page, so look yourself.</div> : null}
    </div>
  );
}

/** One line on how the check went, or nothing before there is one. */
export function CheckSummary({ check, marks }: { check: AiCheck; marks: Verdict[] }) {
  const n = (m: Verdict) => marks.filter((x) => x === m).length;
  const say: [Verdict, string][] = [["doesnt_match", n("doesnt_match") === 1 ? "doesn't match" : "don't match"], ["couldnt_open", "couldn't be opened"], ["unchecked", "not checked"], ["matches", n("matches") === 1 ? "matches" : "match"]];
  return (
    <div className="aisum" role="status">
      <div className="marks"><b>AI check</b>{say.filter(([m]) => n(m)).map(([m, l]) => <span key={m} className={`mark ${m}`}>{n(m)} {l}</span>)}</div>
      <div className="small muted">{check.by ? `Added by ${check.by}, ` : ""}{day(check.at)}. An AI can be wrong, so open a few links yourself.</div>
    </div>
  );
}

/** Hands the reviewer a prompt for their own AI and takes its answer back. It never accepts or rejects anything. */
export function AskAi({ id, slug, again, done }: { id: string; slug: string; again: boolean; done: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const { data, error: loadError } = useLoad<{ code: string; message: string; full: string }>(open ? `review/prompt?id=${encodeURIComponent(id)}` : null);
  const [text, setText] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const { busy, error, act } = useAct();
  const send = (get: () => FromFile | Promise<FromFile>) => act(async () => {
    const got = await get();
    if ("error" in got) throw new Error(got.error);
    await call("review/ai-check", { id, answer: got.text });
    setText("");
    setOpen(false);
    await done();
  });
  return (
    <details className="nest askai" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>{again ? "Run the AI check again" : "Check it with your own AI"}</summary>
      <div className="small">
        <p>Your AI opens every link and compares it with the report. You still decide.</p>
        {loadError && <p className="err-msg">{loadError}</p>}
        {!data && !loadError && <p className="muted">Loading…</p>}
        {data && <>
          <p><b>1. Give this to an AI that can open web pages</b></p>
          <CopyBox text={data.message} full={data.full} label="Copy the prompt" fileName={`check-${slug}.md`} holds="the script's rules on sources, the sources directory and this report" />
          <p style={{ marginTop: 14 }}><b>2. Bring back its answer</b></p>
          <input ref={picker} type="file" hidden aria-label="Your AI's answer" accept={ACCEPT} onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) send(async () => {
              try { return readCheck(new Uint8Array(await f.slice(0, MAX_FILE + 1).arrayBuffer())); }
              catch { return { error: "That file couldn't be read. If it's in iCloud or another cloud folder, download it to your device first." }; }
            });
          }} />
          <div className="attach">
            <button type="button" className="btn ghost" disabled={busy} onClick={() => picker.current?.click()}>{busy ? "Reading…" : "Attach its file"}</button>
            <span className="muted">or paste it below</span>
          </div>
          <textarea rows={3} aria-label="Your AI's answer" placeholder="Paste the JSON your AI returned" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} />
          {text.trim() && <button type="button" className="btn" style={{ marginTop: 8 }} disabled={busy} onClick={() => send(() => readCheck(text))}>Show the results</button>}
          {error && <p className="err-msg" role="alert">{error}</p>}
        </>}
      </div>
    </details>
  );
}
