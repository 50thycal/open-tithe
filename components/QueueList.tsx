"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { call, day, useAct, useLoad, useMe } from "./api";
import RequestChurch from "./RequestChurch";

interface Req { id: string; name: string; city: string; region: string; claimed_by: string | null; claimed_until: string | null; checking: boolean }

export function requestState(r: Req): string {
  if (r.checking) return "Being checked";
  return r.claimed_by ? `${r.claimed_by} has it until ${day(r.claimed_until!)}` : "Open";
}

export default function QueueList() {
  const me = useMe();
  const router = useRouter();
  const { data, error, reload } = useLoad<{ requests: Req[] }>(me && me.mode !== "off" ? "queue" : null);
  const [q, setQ] = useState("");
  const { busy, error: actError, act } = useAct();
  if (me?.mode === "off") return <p className="card">Requests aren&apos;t switched on yet.</p>;
  const list = (data?.requests ?? []).filter((r) => `${r.name} ${r.city} ${r.region}`.toLowerCase().includes(q.trim().toLowerCase()));
  const take = (id: string) => {
    if (!me?.user) return router.push(`/account?next=${encodeURIComponent(`/queue/${id}`)}`);
    act(async () => { await call("queue/claim", { id }); router.push(`/queue/${id}`); });
  };
  return (
    <>
      <RequestChurch onAdded={reload} />
      <h2>Requested{data ? ` · ${data.requests.length}` : ""}</h2>
      {error && <p className="err-msg">{error}</p>}
      {actError && <p className="err-msg" role="alert">{actError}</p>}
      {!data && !error && <p className="muted small">Loading…</p>}
      {data && data.requests.length > 8 && <input type="search" aria-label="Search the queue" placeholder="Search the queue" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 10 }} />}
      {data && data.requests.length === 0 && <p className="card">Nothing is waiting. Request the first one.</p>}
      {list.map((r) => {
        const mine = !!me?.user && r.claimed_by === me.user.username;
        return (
          <div key={r.id} className="row qrow">
            <div>
              <strong>{r.name}</strong>
              <div className="small muted">{r.city}, {r.region}{r.claimed_by || r.checking ? ` · ${mine && !r.checking ? `yours until ${day(r.claimed_until!)}` : requestState(r)}` : ""}</div>
            </div>
            {mine ? <Link href={`/queue/${r.id}`} className="btn sm">Continue</Link>
              : !r.claimed_by && !r.checking ? <button className="btn ghost sm" disabled={busy} onClick={() => take(r.id)}>I&apos;ll do it</button> : null}
          </div>
        );
      })}
    </>
  );
}
