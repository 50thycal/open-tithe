"use client";
import Link from "next/link";
import { useState } from "react";
import type { Kind } from "@/lib/lookups";
import { byPlace } from "@/lib/states";
import { useLoad, useMe } from "./api";
import { STATE_TEXT, type LookState } from "./PersonLookups";
import SortBy from "./SortBy";

export interface Quick { slug: string; key: string; church: string; city: string; region: string; title: string; kind: Kind; minutes?: number }
const FIRST = 4;
const SORTS = { start: "Mixed", short: "Shortest", church: "Church", state: "State" };
type Sort = keyof typeof SORTS;

/** The first few differ in kind and church, so the list shows what there is to do instead of one question four times. */
function mixed(list: Quick[]): Quick[] {
  const first: Quick[] = [];
  for (const i of list) if (first.length < FIRST && !first.some((f) => f.kind === i.kind || f.slug === i.slug)) first.push(i);
  return [...first, ...list.filter((i) => !first.includes(i))];
}

/** Lookups for people, across every church. */
export default function QuickLookups({ items }: { items: Quick[] }) {
  const me = useMe();
  const { data } = useLoad<{ states: Record<string, LookState> }>(me && me.mode !== "off" ? "lookups" : null);
  const [all, setAll] = useState(false);
  const [sort, setSort] = useState<Sort>("start");
  const at = (i: Quick) => data?.states[`${i.slug}/${i.key}`];
  const time = (a: Quick, b: Quick) => (a.minutes ?? 99) - (b.minutes ?? 99);
  const church = (a: Quick, b: Quick) => a.church.localeCompare(b.church) || time(a, b);
  const second = (i: Quick) => Number(at(i)?.state === "one");
  const sorted = items.filter((i) => { const s = at(i); return !s || (s.state === "one" && !s.mine && !s.no); })
    .sort((a, b) => (sort === "church" ? church(a, b) : sort === "state" ? byPlace(a, b) || church(a, b) : sort === "short" ? time(a, b) || church(a, b)
      : second(b) - second(a) || time(a, b) || church(a, b)));
  const open = sort === "start" ? mixed(sorted) : sorted;
  if (!open.length) return null;
  return (
    <>
      <SortBy title={`Quick lookups for a person · ${open.length}`} options={SORTS} value={sort} onChange={setSort} />
      <p className="small muted" style={{ marginTop: 0 }}>What an AI couldn&apos;t get. Follow the steps and type in what you find.</p>
      {(all ? open : open.slice(0, FIRST)).map((i) => (
        <Link key={`${i.slug}/${i.key}`} href={`/church/${i.slug}#look-${i.key}`} className="row qrow">
          <div><strong>{i.title}</strong><div className="small muted">{i.church} · {i.city}, {i.region}{at(i) ? ` · ${STATE_TEXT[at(i)!.state]}` : ""}</div></div>
          <span className="small muted" style={{ whiteSpace: "nowrap" }}>{i.minutes ? `${i.minutes} min` : ""} ›</span>
        </Link>
      ))}
      {open.length > FIRST && <p className="small"><button className="linkish" onClick={() => setAll(!all)} aria-expanded={all}>{all ? "Show fewer" : `Show all ${open.length}`}</button></p>}
    </>
  );
}
