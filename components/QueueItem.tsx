"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { agentPrompt, runPack } from "@/lib/prompt";
import { call, day, useAct, useLoad, useMe } from "./api";
import CopyBox from "./CopyBox";
import Submitter from "./Submitter";

interface Req { id: string; name: string; city: string; region: string; website: string | null; claimed_by: string | null; claimed_until: string | null; checking: boolean; past?: "pending" | "done"; slug?: string }

/** One requested church: take it, copy the prompt, send the result. */
export default function QueueItem({ id, site }: { id: string; site: string }) {
  const me = useMe();
  const router = useRouter();
  const { data: r, error, reload } = useLoad<Req>(me && me.mode !== "off" ? `queue/item?id=${encodeURIComponent(id)}` : null);
  const { busy, error: actError, act } = useAct();
  if (error) return <p className="card">{error} <Link href="/queue">Back to the queue</Link></p>;
  if (!r) return <p className="muted small">Loading…</p>;
  if (r.past === "done") return <><h1>This one is on the site</h1><p>Someone finished the first report. <Link href={`/church/${r.slug}`}>See its figures</Link></p></>;
  if (r.past === "pending") return <><h1>Waiting for a look</h1><p>A person looks at typed-in requests before they show in the queue. Keep this link and look again in a few days.</p></>;
  const mine = !!me?.user && r.claimed_by === me.user.username;
  const place = `${r.city}, ${r.region}`;
  const opts = { site, name: r.name, place };
  return (
    <>
      <h1>{r.name}</h1>
      <p className="muted" style={{ marginTop: 0 }}>
        {place}{r.website ? <> · <a href={r.website} target="_blank" rel="noopener noreferrer nofollow">website</a></> : null}
      </p>
      {r.checking && <p className="banner">A report for this church is being checked.</p>}
      {!mine && !r.checking && <p>{r.claimed_by ? "Someone is working on it." : "Waiting for a volunteer to start."} <span className="muted">Did you ask for it? Keep this link and look again in a week or so. It leads to the figures once they&apos;re in.</span></p>}
      {!me?.user ? (
        <Link className="btn" href={`/account?next=${encodeURIComponent(`/queue/${id}`)}`}>Sign in to take it</Link>
      ) : !mine ? (
        r.claimed_by ? <p className="card">{r.claimed_by} has this one until {day(r.claimed_until!)}. <Link href="/queue">Pick another</Link></p>
          : <button className="btn" disabled={busy} onClick={() => act(async () => { await call("queue/claim", { id }); await reload(); })}>I&apos;ll do it</button>
      ) : (
        <>
          <p className="small">
            It&apos;s yours until {day(r.claimed_until!)}.{" "}
            <button className="linkish" disabled={busy} onClick={() => act(async () => { await call("queue/release", { id }); router.push("/queue"); })}>Let it go</button>
          </p>
          <h2>1. Give this to your AI</h2>
          <CopyBox text={agentPrompt(opts)} full={runPack(opts)} fileName={`opentithe-${r.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.md`} />
          <h2>2. Send what it returns</h2>
          <Submitter requestId={id} />
        </>
      )}
      {actError && <p className="err-msg" role="alert">{actError}</p>}
    </>
  );
}
