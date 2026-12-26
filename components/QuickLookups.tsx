"use client";
import Link from "next/link";
import { useState } from "react";
import { useLoad, useMe } from "./api";
import { STATE_TEXT, type LookState } from "./PersonLookups";

export interface Quick { slug: string; key: string; church: string; place: string; title: string; minutes?: number }
const FIRST = 4;

/** Lookups for people, across every church: ones waiting for a second person first, then the shortest. */
export default function QuickLookups({ items }: { items: Quick[] }) {
  const me = useMe();
  const { data } = useLoad<{ states: Record<string, LookState> }>(me && me.mode !== "off" ? "lookups" : null);
  const [all, setAll] = useState(false);
  const at = (i: Quick) => data?.states[`${i.slug}/${i.key}`];
  const open = items.filter((i) => { const s = at(i); return !s || (s.state === "one" && !s.mine && !s.no); })
    .sort((a, b) => Number(at(b)?.state === "one") - Number(at(a)?.state === "one") || (a.minutes ?? 99) - (b.minutes ?? 99) || a.church.localeCompare(b.church));
  if (!open.length) return null;
  return (
    <>
      <h2>Quick lookups for a person · {open.length}</h2>
      <p className="small muted" style={{ marginTop: 0 }}>What an AI couldn&apos;t get. Follow the steps and type in what you find.</p>
      {(all ? open : open.slice(0, FIRST)).map((i) => (
        <Link key={`${i.slug}/${i.key}`} href={`/church/${i.slug}#look-${i.key}`} className="row qrow">
          <div><strong>{i.title}</strong><div className="small muted">{i.church} · {i.place}{at(i) ? ` · ${STATE_TEXT[at(i)!.state]}` : ""}</div></div>
          <span className="small muted" style={{ whiteSpace: "nowrap" }}>{i.minutes ? `${i.minutes} min` : ""} ›</span>
        </Link>
      ))}
      {open.length > FIRST && <p className="small"><button className="linkish" onClick={() => setAll(!all)} aria-expanded={all}>{all ? "Show fewer" : `Show all ${open.length}`}</button></p>}
    </>
  );
}
