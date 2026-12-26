import { KINDS, rowText, type Answer, type Kind } from "@/lib/lookups";

/** One person's answer to a lookup, in plain words. */
export default function AnswerView({ kind, answer: a }: { kind: Kind; answer: Answer }) {
  return (
    <div className="answer">
      {a.found ? <ul>{a.rows.map((r, i) => <li key={i}>{rowText(kind, r)}{a.planned ? " (budget)" : ""}</li>)}</ul> : <p>{KINDS[kind].nothing}.</p>}
      {a.quote && <p className="muted">“{a.quote}”</p>}
      {a.note && <p className="muted">Note: {a.note}</p>}
      <p className="muted">{a.seen ? `Seen ${a.seen} · ` : ""}<a href={a.url} target="_blank" rel="noopener noreferrer nofollow">where they looked</a></p>
    </div>
  );
}
