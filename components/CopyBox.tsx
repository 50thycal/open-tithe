"use client";
import { useState } from "react";

/**
 * The short prompt sits behind a tap; Copy puts the full run pack (prompt plus every
 * document a run needs) on the clipboard, and Download saves the same text as
 * a file to attach, for AIs whose page readers summarize long pages.
 */
export default function CopyBox({ text, full, fileName = "opentithe-run.md", label = "Copy full prompt", holds = "the full protocol, field list, report format and sources directory" }: { text: string; full?: string; fileName?: string; label?: string; holds?: string }) {
  const [done, setDone] = useState(false);
  const body = full ?? text;
  return (
    <div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          className="btn"
          onClick={async () => {
            await navigator.clipboard.writeText(body);
            setDone(true);
            setTimeout(() => setDone(false), 1800);
          }}
        >
          {done ? "Copied" : label}
        </button>
        {full && (
          <button
            className="btn ghost"
            onClick={() => {
              const url = URL.createObjectURL(new Blob([body], { type: "text/markdown" }));
              const a = document.createElement("a");
              a.href = url;
              a.download = fileName;
              a.click();
              setTimeout(() => URL.revokeObjectURL(url), 1000);
            }}
          >
            Download as file
          </button>
        )}
      </div>
      <details className="nest">
        <summary>What&apos;s in the prompt</summary>
        <div>
          {full && <p className="small muted" style={{ marginTop: 0 }}>The message below plus {holds}, about {Math.round(body.length / 1000)}k characters, so the AI doesn&apos;t have to open and summarize them. If your AI won&apos;t take a paste that long, attach the file instead.</p>}
          <pre style={{ maxHeight: 260, overflowY: "auto", margin: 0 }}>{text}</pre>
        </div>
      </details>
    </div>
  );
}
