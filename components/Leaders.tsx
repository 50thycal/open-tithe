"use client";
import { useState } from "react";
import { useLoad, useMe } from "./api";
import { HowPoints } from "./Account";

const FIRST = 5;

export default function Leaders() {
  const me = useMe();
  const [all, setAll] = useState(false);
  const on = !!me && me.mode !== "off";
  const { data, error } = useLoad<{ leaders: { username: string; points: number; reports: number; lookups: number }[] }>(on ? "leaders" : null);
  if (me && !on) return null;
  const rows = data?.leaders ?? [];
  return (
    <>
      <h2>Leaderboard</h2>
      {error ? <p className="err-msg">{error}</p> : !data ? <p className="card muted">Loading…</p>
        : rows.length === 0 ? <p className="card">Nobody has points yet. The first accepted report takes the lead.</p>
        : <ol className="leaders">
            {(all ? rows : rows.slice(0, FIRST)).map((l) => (
              <li key={l.username} className={l.username === me?.user?.username ? "me" : undefined}>
                <span>{l.username}{l.username === me?.user?.username ? " (you)" : ""}<span className="small muted"> · {[l.reports && `${l.reports} ${l.reports === 1 ? "report" : "reports"}`, l.lookups && `${l.lookups} ${l.lookups === 1 ? "lookup" : "lookups"}`].filter(Boolean).join(", ")}</span></span>
                <b>{l.points} pts</b>
              </li>
            ))}
          </ol>}
      {rows.length > FIRST && <p className="small"><button className="linkish" onClick={() => setAll(!all)} aria-expanded={all}>{all ? "Show fewer" : `Show the top ${rows.length}`}</button></p>}
      <HowPoints />
    </>
  );
}
