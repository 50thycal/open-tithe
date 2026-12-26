"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { POINTS } from "@/lib/points";
import { call, day, refreshMe, useAct, useLoad, useMe } from "./api";

export function HowPoints() {
  return (
    <details className="nest">
      <summary>How points work</summary>
      <div className="small">
        <ul style={{ paddingLeft: 18, margin: 0 }}>
          <li><b>{POINTS.firstReport}</b> for the first report on a church</li>
          <li><b>{POINTS.perFigure}</b> for each figure nobody had found yet</li>
          <li><b>{POINTS.secondCheck}</b> for being the second person to check a church</li>
          <li><b>{POINTS.lookup}</b> for a lookup done by hand, and the same for the second person who finds the same answer</li>
        </ul>
        <p>Points arrive after a person checks the report, not when you send it.</p>
      </div>
    </details>
  );
}

function SignIn({ next, preview }: { next: string; preview: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup" | "recover">("signup");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [recovery, setRecovery] = useState("");
  const [copied, setCopied] = useState(false);
  const { busy, error, act, setError } = useAct();
  const go = async () => { await refreshMe(); if (next) router.push(next); };

  if (recovery) return (
    <div className="card sheet">
      <h1>Save your recovery code</h1>
      <p>The site doesn&apos;t ask for your email, so this code is the only way back in if you forget your password.</p>
      <p className="code" aria-label="Recovery code">{recovery}</p>
      <div className="actions">
        <button className="btn ghost" onClick={async () => { await navigator.clipboard.writeText(recovery); setCopied(true); }}>{copied ? "Copied" : "Copy it"}</button>
        <button className="btn" onClick={go}>I&apos;ve saved it</button>
      </div>
    </div>
  );

  const title = { login: "Sign in", signup: "Create an account", recover: "Get back in" }[mode];
  const swap = (m: typeof mode) => { setMode(m); setError(""); setPassword(""); };
  return (
    <div className="card sheet">
      <h1>{title}</h1>
      {mode === "signup" && <p className="muted">To take churches from the queue and earn points.</p>}
      <form onSubmit={(e) => {
        e.preventDefault();
        act(async () => {
          const out = await call<{ recovery?: string }>(mode, { username, password, code });
          setPassword("");
          if (out.recovery) setRecovery(out.recovery); else await go();
        });
      }}>
        <label>Username{mode === "signup" && <span className="muted small"> · everyone can see it</span>}<input type="text" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e) => setUsername(e.target.value)} required maxLength={20} /></label>
        {mode === "recover" && <label>Recovery code<input type="text" autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} required maxLength={40} /></label>}
        <label>{mode === "recover" ? "New password" : "Password"}{mode !== "login" && <span className="muted small"> · 10 characters or more</span>}
          <input type="password" name="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === "login" ? 1 : 10} maxLength={200} />
        </label>
        <button className="btn" disabled={busy}>{busy ? "One moment…" : title}</button>
      </form>
      {error && <p className="err-msg" role="alert">{error}</p>}
      {mode === "signup" && <p className="small muted">By creating an account you agree to the <Link href="/terms">terms</Link>.</p>}
      <p className="small">
        {mode !== "login" ? <button className="linkish" onClick={() => swap("login")}>I have an account</button> : <button className="linkish" onClick={() => swap("signup")}>Create an account</button>}
        {mode === "login" && <> · <button className="linkish" onClick={() => swap("recover")}>Forgot password</button></>}
      </p>
      {mode === "signup" && (
        <details className="nest"><summary>What the site keeps</summary><div className="small">
          <p>Your username, a scrambled copy of your password, and the reports and lookups you send. No email, no real name. Your username shows next to reports and lookups you add, on churches you take from the queue and on the leaderboard. You can delete your account at any time. <Link href="/privacy">More on privacy</Link></p>
        </div></details>
      )}
      {preview && <p className="banner">This is a test copy. Nothing here is saved, and accepted reports don&apos;t reach the map. <button className="linkish" disabled={busy} onClick={() => act(async () => { await call("preview-login", {}); await go(); })}>Try it with a test account</button></p>}
    </div>
  );
}

interface Mine {
  submissions: { id: string; slug: string; name: string; status: "waiting" | "accepted" | "returned"; note: string | null; created_at: string; amount: number | null; reason: string | null }[];
  finds: { id: string; church_slug: string; lookup: string; church: string; title: string; status: "waiting" | "accepted" | "returned" | "dropped"; second: boolean; checked: boolean; note: string | null; created_at: string; amount: number | null }[];
  claims: { id: string; name: string; city: string; region: string; claimed_until: string }[];
}
const STATUS = { waiting: "Being checked", accepted: "On the site", returned: "Needs changes" };

export default function Account({ next }: { next: string }) {
  const me = useMe();
  const { data, error } = useLoad<Mine>(me?.user ? "account" : null);
  const [sure, setSure] = useState(false);
  const { busy, error: actError, act } = useAct();
  if (!me) return <p className="muted small">Loading…</p>;
  if (me.mode === "off") return <p className="card">Accounts aren&apos;t switched on yet.</p>;
  if (!me.user) return <SignIn next={next} preview={me.mode === "preview"} />;
  return (
    <>
      <h1>{me.user.username}</h1>
      {me.user.renamed && <p className="card">A reviewer changed your username. Your reports and points are still here, and your old name still signs you in.</p>}
      <div className="tiles two">
        <span className="tile"><b>{me.user.points}</b><span>points</span></span>
        <span className="tile"><b>{data ? data.submissions.filter((s) => s.status === "accepted").length : "–"}</b><span>reports on the site</span></span>
      </div>
      <HowPoints />
      {me.user.reviewer && <p><Link href="/review" className="btn">Open the review desk</Link></p>}
      {error && <p className="err-msg">{error}</p>}
      {data && data.claims.length > 0 && <>
        <h2>You&apos;re working on</h2>
        {data.claims.map((c) => <Link key={c.id} href={`/queue/${c.id}`} className="row"><strong>{c.name}</strong><div className="small muted">{c.city}, {c.region} · yours until {day(c.claimed_until)}</div></Link>)}
      </>}
      {data && <>
        <h2>Your reports</h2>
        {data.submissions.length === 0 && <p className="card">None yet. <Link href="/queue">Pick a church from the queue</Link>.</p>}
        {data.submissions.map((s) => (
          <div key={s.id} className="row">
            <div className="top"><strong>{s.status === "accepted" ? <Link href={`/church/${s.slug}`}>{s.name}</Link> : s.name}</strong><span className="small muted">{STATUS[s.status]}</span></div>
            <div className="small muted">Sent {day(s.created_at)}{s.amount ? ` · ${s.amount} points for ${s.reason}` : ""}</div>
            {s.note && <p className="small" style={{ marginBottom: 0 }}>{s.note}</p>}
            {s.status === "returned" && <Link href="/submit" className="small">Send a fixed version</Link>}
          </div>
        ))}
      </>}
      {data && data.finds.length > 0 && <>
        <h2>Your lookups</h2>
        {data.finds.map((f) => (
          <div key={f.id} className="row">
            <div className="top"><strong><Link href={`/church/${f.church_slug}#look-${f.lookup}`}>{f.title}</Link></strong><span className="small muted">{f.status === "waiting" ? "Being checked" : f.status === "returned" ? "Sent back" : f.status === "dropped" ? "Not used" : f.checked || f.second ? "On the site" : "Needs a second person"}</span></div>
            <div className="small muted">{f.church} · sent {day(f.created_at)}{f.amount ? ` · ${f.amount} points` : ""}</div>
            {f.note && f.status === "returned" && <p className="small" style={{ marginBottom: 0 }}>{f.note}</p>}
          </div>
        ))}
      </>}
      <p style={{ marginTop: 28 }}><button className="btn ghost" disabled={busy} onClick={() => act(async () => { await call("logout", {}); await refreshMe(); })}>Sign out</button></p>
      <details className="nest">
        <summary>Delete my account</summary>
        <div className="small">
          <p>This removes your username, password and points for good. Reports already on the site stay, credited to &ldquo;former-volunteer&rdquo;.</p>
          <label className="tick"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> I understand this can&apos;t be undone</label>
          <button className="btn danger" disabled={!sure || busy} onClick={() => act(async () => { await call("delete-account", {}); await refreshMe(); })}>Delete my account</button>
        </div>
      </details>
      {actError && <p className="err-msg" role="alert">{actError}</p>}
    </>
  );
}
