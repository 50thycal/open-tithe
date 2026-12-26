"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { POINTS } from "@/lib/points";
import type { Lookup } from "@/lib/lookups";
import { useLoad, useMe } from "./api";
import LookupForm from "./LookupForm";

export interface LookState { state: "open" | "checking" | "one" | "comparing" | "checked"; mine: boolean; no: string }
export const STATE_TEXT = { open: "", checking: "being checked", one: "needs a second person", comparing: "being compared", checked: "done" };

function Item({ slug, look, now, reload }: { slug: string; look: Lookup; now?: LookState; reload: () => Promise<void> }) {
  const me = useMe();
  const box = useRef<HTMLDetailsElement>(null);
  const [form, setForm] = useState(false);
  const [sent, setSent] = useState<{ state: string; points: number } | null>(null);
  const state = now?.state ?? "open";
  const id = `look-${look.key}`;
  // A link from the queue opens the lookup it names.
  // After a move inside the site the address can change just after this shows, so it looks again a moment later.
  useEffect(() => {
    const look = () => { if (window.location.hash === `#${id}` && box.current && !box.current.open) { box.current.open = true; box.current.scrollIntoView({ block: "start" }); } };
    look();
    const later = setTimeout(look, 150);
    window.addEventListener("hashchange", look);
    return () => { clearTimeout(later); window.removeEventListener("hashchange", look); };
  }, [id]);
  const free = state === "open" || state === "one";

  return (
    <details className="nest look" id={id} ref={box}>
      <summary><span>{look.title}</span><span className="small muted">{[look.minutes ? `${look.minutes} min` : "", STATE_TEXT[state]].filter(Boolean).join(" · ")}</span></summary>
      <div className="small">
        {look.why && <p><b>Why a person:</b> {look.why}</p>}
        {look.agree && <p className="banner">{look.agree}</p>}
        {free && <>
          <ol>{look.steps.map((s, i) => <li key={i}>{s}</li>)}</ol>
          {look.write_down && <p><b>Write down:</b> {look.write_down}{/[.!?]$/.test(look.write_down) ? "" : "."}</p>}
        </>}
        {sent ? (
          <p className="ok-msg" role="status">{sent.state === "checked" ? `Both answers match, so it's on the page now. You earned ${sent.points} points.` : sent.state === "comparing" ? "Thanks. A reviewer compares the two answers next." : `Thanks. A reviewer looks at it next, and you get ${POINTS.lookup} points if it's accepted. Then a second person checks it.`}</p>
        ) : now?.mine ? <p>{state === "checking" ? "Your answer is being checked." : state === "comparing" ? "Two answers are being compared." : "You answered this one. It goes on the page once a second person finds the same."}</p>
          : state === "checking" ? <p>Someone&apos;s answer is being checked. If it&apos;s accepted, this one will need a second person.</p>
          : state === "comparing" ? <p>Two people have answered, and a reviewer is comparing them.</p>
          : state === "checked" ? <p>This one is done. The answer shows on this page in a moment.</p>
          : form ? <LookupForm slug={slug} look={look} second={state === "one"} done={(s, points) => { setSent({ state: s, points }); reload(); requestAnimationFrame(() => box.current?.scrollIntoView({ block: "start" })); }} />
          : <>
            {state === "one" && <p><b>One person has answered.</b> The answer stays hidden until a second person finds the same thing.</p>}
            {now?.no ? <p>{now.no}</p> : (
              <div className="actions" style={{ margin: "12px 0 0" }}>
                <a className="btn sm" href={look.url} target="_blank" rel="noopener noreferrer nofollow">Open the site</a>
                {me && me.mode !== "off" && (me.user
                  ? <button className="btn ghost sm" onClick={() => setForm(true)}>Enter what you found</button>
                  : <Link className="btn ghost sm" href={`/account?next=${encodeURIComponent(`/church/${slug}#${id}`)}`}>Sign in to enter it</Link>)}
              </div>
            )}
          </>}
        {form && !sent && <p style={{ marginBottom: 0 }}><a href={look.url} target="_blank" rel="noopener noreferrer nofollow">Open the site again</a></p>}
      </div>
    </details>
  );
}

export default function PersonLookups({ slug, looks }: { slug: string; looks: Lookup[] }) {
  const me = useMe();
  const { data, reload } = useLoad<{ states: Record<string, LookState> }>(me && me.mode !== "off" ? `lookups?slug=${encodeURIComponent(slug)}${me.user ? `&as=${me.user.id}` : ""}` : null);
  return <>{looks.map((l) => <Item key={l.key} slug={slug} look={l} now={data?.states[`${slug}/${l.key}`]} reload={reload} />)}</>;
}
