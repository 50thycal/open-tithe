"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { ChurchPick } from "./Review";
import { call, day, useAct, useLoad, useMe } from "./api";

/** Opens on a tap, and asks the site for nothing before that. */
function Fold({ title, side, open: first = false, children }: { title: string; side?: string; open?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(first);
  useEffect(() => { if (first) setOpen(true); }, [first]);
  return <details className="nest" open={open} onToggle={(e) => { if (e.target === e.currentTarget) setOpen(e.currentTarget.open); }}><summary><span>{title}</span>{side && <span className="small muted">{side}</span>}</summary>{open && <div>{children}</div>}</details>;
}

interface Hidden { hidden: { slug: string; name: string; place: string; note: string | null; username: string | null; at: string }[] }

function Churches({ churches, first }: { churches: ChurchPick[]; first: string }) {
  const { data, error, reload } = useLoad<Hidden>("review/hidden");
  const [church, setChurch] = useState(first);
  const [note, setNote] = useState("");
  const preview = useMe()?.mode === "preview";
  const { busy, error: actError, act } = useAct();
  const router = useRouter();
  useEffect(() => { if (first) setChurch(first); }, [first]);
  if (error) return <p className="err-msg">{error}</p>;
  if (!data) return <p className="muted small">Loading…</p>;
  const off = new Set(data.hidden.map((h) => h.slug));
  const set = (slug: string, hide: boolean) => act(async () => { await call("review/hide", { slug, hide, note }); setChurch(""); setNote(""); await reload(); router.refresh(); });
  return (
    <>
      <div className="form">
        <label>Church<select value={off.has(church) ? "" : church} onChange={(e) => setChurch(e.target.value)}><option value="">Pick one</option>{churches.filter((c) => !off.has(c.slug)).map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>
        {church && !off.has(church) && <>
          <label>Reason<span className="muted small"> · optional, only reviewers see it</span><input type="text" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></label>
          <p className="small muted" style={{ margin: 0 }}>It leaves the map, progress, counts, public data and link previews at once. Nothing is deleted, and you can show it again.{preview && " On this test copy, its page may still open."}</p>
          <div className="actions" style={{ margin: 0 }}><button className="btn" disabled={busy} onClick={() => set(church, true)}>{busy ? "Hiding…" : "Hide it"}</button></div>
        </>}
      </div>
      {actError && <p className="err-msg" role="alert">{actError}</p>}
      <h3>Hidden · {data.hidden.length}</h3>
      {data.hidden.map((h) => (
        <div key={h.slug} className="row qrow">
          <div><strong>{h.name}</strong><div className="small muted">{h.place} · hidden {day(h.at)}{h.username ? ` by ${h.username}` : ""}</div>{h.note && <div className="small" style={{ overflowWrap: "anywhere" }}>{h.note}</div>}</div>
          <button className="btn ghost sm" disabled={busy} onClick={() => set(h.slug, false)}>Show again</button>
        </div>
      ))}
    </>
  );
}

interface Person { id: string; username: string; created_at: string; points: number; reports: number; waiting: number; lookups: number; locked: "yours" | "reviewer" | null }
interface Everyone { people: Person[]; total: number; blocked: { name: string; at: string; moved: boolean }[] }
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function OnePerson({ p, done }: { p: Person; done: () => Promise<void> }) {
  const [step, setStep] = useState<"rename" | "remove" | null>(null);
  const [to, setTo] = useState("");
  const [block, setBlock] = useState(true);
  const { busy, error, act, setError } = useAct();
  const router = useRouter();
  const go = (path: string, body: object) => act(async () => { await call(path, body); setStep(null); await done(); router.refresh(); });
  const stop = () => { setStep(null); setError(""); };
  return (
    <details className="nest">
      <summary><span style={{ overflowWrap: "anywhere" }}>{p.username}</span><span className="small muted">{many(p.points, "point")}</span></summary>
      <div className="small">
        <p>Joined {day(p.created_at)} · {many(p.reports, "report")} and {many(p.lookups, "lookup")} on the site{p.waiting ? ` · ${many(p.waiting, "report")} waiting` : ""}</p>
        {p.locked ? <p className="muted">{p.locked === "yours" ? "This is your own account, so it can't be renamed or removed here." : "This is a reviewer's account, so it can't be renamed or removed here."}</p>
          : step === "rename" ? <form className="form" onSubmit={(e) => { e.preventDefault(); go("review/rename", { id: p.id, to }); }}>
            <label>New username<input type="text" value={to} onChange={(e) => setTo(e.target.value)} autoCapitalize="none" spellCheck={false} autoComplete="off" required maxLength={20} /></label>
            <p className="muted" style={{ margin: 0 }}>Their reports and points stay, under the new name. {p.username} is blocked for everyone else, but still signs them in. Their account page tells them.</p>
            <div style={{ display: "flex", gap: 6 }}><button className="btn sm" disabled={busy || !to.trim()}>{busy ? "Renaming…" : "Rename it"}</button><button type="button" className="btn ghost sm" onClick={stop}>Leave it</button></div>
          </form>
          : step === "remove" ? <>
            <p><b>Remove this account for good?</b> Reports and lookups already on the site stay, without the name. The points and anything still waiting to be checked go.</p>
            <label className="tick"><input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} /> Also block the name</label>
            <div style={{ display: "flex", gap: 6 }}><button className="btn danger sm" disabled={busy} onClick={() => go("review/remove", { id: p.id, block })}>{busy ? "Removing…" : "Remove it"}</button><button className="btn ghost sm" onClick={stop}>Keep it</button></div>
          </>
          : <div style={{ display: "flex", gap: 6 }}><button className="btn ghost sm" onClick={() => setStep("rename")}>Rename</button><button className="btn ghost sm" onClick={() => setStep("remove")}>Remove</button></div>}
        {error && <p className="err-msg" role="alert">{error}</p>}
      </div>
    </details>
  );
}

function People() {
  const [typed, setTyped] = useState(""), [q, setQ] = useState("");
  const { data, error, reload } = useLoad<Everyone>(`review/people?q=${encodeURIComponent(q)}`);
  const [name, setName] = useState("");
  const { busy, error: actError, act } = useAct();
  useEffect(() => { const t = setTimeout(() => setQ(typed.trim()), 300); return () => clearTimeout(t); }, [typed]);
  if (error) return <p className="err-msg">{error}</p>;
  if (!data) return <p className="muted small">Loading…</p>;
  const set = (n: string, on: boolean) => act(async () => { await call("review/block", { name: n, block: on }); setName(""); await reload(); });
  return (
    <>
      <div className="form"><label>Find a username<input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="none" spellCheck={false} maxLength={20} /></label></div>
      {data.people.length === 0 && <p className="muted small">Nobody by that name.</p>}
      {data.people.map((p) => <OnePerson key={p.id} p={p} done={reload} />)}
      {!q && data.total > data.people.length && <p className="muted small">The newest {data.people.length} of {data.total}. Type part of a name to find the others.</p>}
      <details className="nest">
        <summary><span>Blocked names</span><span className="small muted">{data.blocked.length}</span></summary>
        <div className="small">
          <form className="form" onSubmit={(e) => { e.preventDefault(); set(name, true); }}>
            <label>Block a name<input type="text" value={name} onChange={(e) => setName(e.target.value)} autoCapitalize="none" spellCheck={false} autoComplete="off" maxLength={20} /></label>
            {name.trim() && <button className="btn sm" disabled={busy}>Block it</button>}
          </form>
          <p className="muted">Nobody can sign up with these, or with the same letters and other dashes.</p>
          {data.blocked.map((b) => (
            <div key={b.name} className="row qrow">
              <div><strong>{b.name}</strong>{b.moved && <div className="muted">A renamed person&apos;s old name. It still signs them in.</div>}</div>
              <button className="btn ghost sm" disabled={busy} onClick={() => set(b.name, false)}>Allow it</button>
            </div>
          ))}
          {actError && <p className="err-msg" role="alert">{actError}</p>}
        </div>
      </details>
    </>
  );
}

interface Copies { possible: boolean; key: { name: string; at: string } | null; last: { at: string; bytes: number } | null }
interface NewKey { x: string; y: string; secret: string }

function Backup() {
  const { data, error, reload } = useLoad<Copies>("review/backup");
  const [made, setMade] = useState<NewKey | null>(null);
  const [copied, setCopied] = useState(false);
  const { busy, error: actError, act } = useAct();
  if (error) return <p className="err-msg">{error}</p>;
  if (!data) return <p className="muted small">Loading…</p>;
  // Made here in the browser. Only x and y, the half that locks, are ever sent.
  const make = () => act(async () => {
    const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
    const { x, y, d } = await crypto.subtle.exportKey("jwk", pair.privateKey);
    setCopied(false); setMade({ x: x!, y: y!, secret: `otb-${d}` });
  });
  const late = data.key && Date.now() - Date.parse(data.last?.at ?? data.key.at) > 2 * 86400_000;
  if (!data.possible) return <p className="small">This copy of the site wasn&apos;t deployed from a GitHub repository, so it can&apos;t make backups.</p>;
  if (made) return (
    <div className="small">
      <p><b>Save this backup key now.</b> It&apos;s shown once and the site never gets it. Without it, no copy can be opened by anyone.</p>
      <p className="code" aria-label="Backup key">{made.secret}</p>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button className="btn ghost sm" onClick={() => act(async () => { await navigator.clipboard.writeText(made.secret); setCopied(true); })}>{copied ? "Copied" : "Copy it"}</button>
        <button className="btn sm" disabled={busy} onClick={() => act(async () => { await call("review/backup-key", { x: made.x, y: made.y }); setMade(null); await reload(); })}>I&apos;ve saved it</button>
        <button className="btn ghost sm" onClick={() => setMade(null)}>Cancel</button>
      </div>
      {actError && <p className="err-msg" role="alert">{actError}</p>}
    </div>
  );
  return (
    <div className="small">
      {!data.key ? <>
        <p><b>No copies are being made yet.</b> Set this up once, and a locked copy is stored every day with the project&apos;s private code on GitHub.</p>
        <button className="btn sm" disabled={busy} onClick={make}>Set up backups</button>
      </> : <>
        <p>{data.last ? <><b>Last copy: {day(data.last.at)}.</b> </> : <><b>The first copy comes within a day.</b> </>}Copies are kept for 14 days.</p>
        {late && <p className="err-msg" role="alert">There has been no new copy for more than two days. Look at &ldquo;Daily backup&rdquo; under Actions in the project&apos;s private code on GitHub.</p>}
        <details className="nest"><summary>I lost the backup key</summary><div>
          <p>Make a new one. It opens only the copies made from then on, so the older ones stay locked until they&apos;re deleted.</p>
          <button className="btn ghost sm" disabled={busy} onClick={make}>Make a new key</button>
        </div></details>
      </>}
      <details className="nest"><summary>What a copy holds</summary><div>
        <p>Accounts, reports, points, lookups, requests, ideas, messages, hidden churches and blocked names. Sign-ins and visit counts are left out.</p>
        <p>Something deleted from the site leaves every copy within 14 days. Putting a copy back also brings back what was deleted after it was made.</p>
      </div></details>
      {actError && <p className="err-msg" role="alert">{actError}</p>}
    </div>
  );
}

export default function Manage({ churches, first, hide }: { churches: ChurchPick[]; first: string; hide: boolean }) {
  return (
    <>
      <Fold title="Hide a church" open={hide}><Churches churches={churches} first={first} /></Fold>
      <Fold title="People"><People /></Fold>
      <Fold title="Backup"><Backup /></Fold>
    </>
  );
}
