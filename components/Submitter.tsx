"use client";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { FIELD_BY_ID } from "@/lib/catalog";
import { completeness, doneChecks, figuresFound, missingRequired, stage, STAGE_LABEL } from "@/lib/metrics";
import { ACCEPT, MAX_FILE, readReportFile } from "@/lib/reportFile";
import { parseReport } from "@/lib/validate";
import { call, useAct, useMe } from "./api";

export default function Submitter({ requestId }: { requestId?: string }) {
  const me = useMe();
  const [text, setText] = useState("");
  const [sent, setSent] = useState("");
  const [file, setFile] = useState("");
  const [fileError, setFileError] = useState("");
  const picker = useRef<HTMLInputElement>(null);
  const { busy, error, act } = useAct();
  const result = useMemo(() => parseReport(text), [text]);

  /** The file is read here in the browser and only its text goes in the box. The file itself is never sent. */
  async function attach(f: File) {
    setFileError("");
    try {
      const got = readReportFile(new Uint8Array(await f.slice(0, MAX_FILE + 1).arrayBuffer()));
      if ("error" in got) { setFileError(got.error); return; }
      setText(got.text);
      setFile(f.name);
    } catch {
      setFileError("That file couldn't be read. If it's in iCloud or another cloud folder, download it to your device first.");
    }
  }

  if (sent) return (
    <div className="card" role="status">
      <p className="ok-msg" style={{ marginTop: 0 }}>Sent: {sent}.</p>
      <p>A person checks it before it goes on the site. Your points arrive once it&apos;s accepted.</p>
      <Link href="/account" className="btn ghost">See your reports</Link>
    </div>
  );

  return (
    <div>
      <input ref={picker} type="file" hidden aria-label="Report file" accept={ACCEPT}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) attach(f); }} />
      <div className="attach">
        <button type="button" className="btn ghost" onClick={() => picker.current?.click()}>{file ? "Attach a different file" : "Attach a file"}</button>
        {file ? (
          <span className="small" role="status"><b>{file}</b> <button type="button" className="linkish" onClick={() => { setFile(""); setText(""); }}>Remove</button></span>
        ) : <span className="small muted">or paste it below</span>}
      </div>
      {fileError && <p className="err-msg" role="alert">{fileError}</p>}
      <textarea rows={10} aria-label="Your AI's report" placeholder="Paste the JSON your AI returned" value={text} onChange={(e) => { setText(e.target.value); setFile(""); setFileError(""); }} spellCheck={false} />
      {result && !result.ok && (
        <div className="card" style={{ marginTop: 10 }}>
          <b className="err-msg">This file needs fixes before you can send it.</b>
          <p className="small muted">Paste these errors back to your AI and ask it to fix the file.</p>
          <pre className="small">{result.errors.join("\n")}</pre>
        </div>
      )}
      {result?.ok && (() => {
        const r = result.report;
        const miss = missingRequired(r);
        const left = doneChecks(r).filter((c) => !c.pass);
        return (
          <div className="card" style={{ marginTop: 10 }}>
            <p className="ok-msg" style={{ marginTop: 0 }}>Ready to send: {r.church.name}, {r.church.city} {r.church.region}</p>
            <p className="small">{figuresFound(r).found} of {figuresFound(r).total} figures found · would show as <b>{STAGE_LABEL[stage(r)]}</b></p>
            {result.warnings.length > 0 && (
              <details className="nest" open><summary>Worth fixing first · {result.warnings.length}</summary>
                <div className="small"><ul style={{ margin: 0, paddingLeft: 18 }}>{result.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>
              </details>
            )}
            {(miss.length > 0 || left.length > 0) && (
              <details className="nest"><summary>Still open · {completeness(r)}% looked into</summary><div>
                {miss.length > 0 && <p className="small">Missing: {miss.map((m) => FIELD_BY_ID[m].label).join(", ")}</p>}
                {left.map((c) => <div key={c.id} className="check no"><span className="ic">✗</span>{c.label}</div>)}
              </div></details>
            )}
            <div style={{ marginTop: 12 }}>
              {me?.user ? (
                <button className="btn" disabled={busy} onClick={() => act(async () => { await call("submit", { report: r, request_id: requestId }); setSent(r.church.name); })}>{busy ? "Sending…" : "Send for checking"}</button>
              ) : me?.mode === "off" ? <p className="small muted">Sending reports isn&apos;t switched on yet.</p>
                : <p className="small">To send it and earn points, <Link href="/account?next=/submit" target="_blank">sign in</Link>, then come back to this tab. <button className="linkish" onClick={async () => (await import("./api")).refreshMe()}>I&apos;ve signed in</button></p>}
            </div>
            {error && <p className="err-msg" role="alert">{error}</p>}
          </div>
        );
      })()}
    </div>
  );
}
