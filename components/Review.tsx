"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { FIELD_BY_ID, FIELDS, SOURCE_LABEL, STATUS_LABEL } from "@/lib/catalog";
import type { AiCheck } from "@/lib/reviewCheck";
import { same } from "@/lib/same";
import type { ChurchReport, FieldValue, Source } from "@/lib/types";
import { AskAi, CheckSummary, Mark, ORDER, Said, type Verdict } from "./AiCheck";
import type { Idea } from "./IdeaBox";
import ReviewFinds from "./ReviewFinds";
import { call, day, refreshMe, useAct, useLoad, useMe } from "./api";

interface List {
  reports: { id: string; slug: string; name: string; city: string; region: string; username: string | null; created_at: string }[];
  requests: { id: string; name: string; city: string; region: string; website: string | null; created_at: string }[];
  unread: number;
  ideas: number;
  lookups: number;
}
interface Info { stage: string; looked: number; found: number; total: number; left: string[] }
interface One {
  id: string; status: string; username: string | null; slug: string; asked: string | null; report: ChurchReport;
  before: (Info & { fields: Record<string, FieldValue> }) | null; after: Info; lost: string[]; warnings: string[]; points: { amount: number; reason: string }; same_city: string[];
  code: string; check: AiCheck | null; items: { id: string; label: string; sources: Source[] }[];
}
interface Msg { id: string; kind: "form" | "in" | "out"; topic: string | null; church_slug: string | null; name: string | null; email: string | null; subject: string | null; body: string; state: string; created_at: string; sent_at: string | null }
interface Mail { messages: Msg[]; mail_on: boolean; address: string | null }
export interface ChurchPick { slug: string; name: string; url: string }

const show = (f?: FieldValue) => (!f ? "not there" : typeof f.value === "number" ? `${f.minimum ? "at least " : ""}${f.value.toLocaleString("en-US")}${f.planned ? " (budget)" : ""}` : STATUS_LABEL[f.status].toLowerCase());

const Links = ({ sources }: { sources: Source[] }) => (
  <ul>{sources.map((s, i) => <li key={i}><a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{s.title || s.url}</a> <span className="muted">{SOURCE_LABEL[s.type]}</span>{s.quote && <div className="muted">“{s.quote}”</div>}</li>)}</ul>
);

function ReportCheck({ id, done }: { id: string; done: () => void }) {
  const { data: d, error, reload } = useLoad<One>(`review/report?id=${encodeURIComponent(id)}`);
  const [note, setNote] = useState("");
  const { busy, error: actError, act } = useAct();
  if (error) return <p className="err-msg">{error}</p>;
  if (!d) return <p className="muted small">Loading…</p>;
  const c = d.report.church;
  // Compared by what they hold: the database and the files keep keys in different orders.
  const changed = FIELDS.filter((f) => !same(d.before?.fields[f.id], d.report.fields[f.id]));
  const asked = new Set(d.items.map((i) => i.id));
  const said = (id: string) => d.check?.checks.find((c) => c.id === id);
  const mark = (id: string): Verdict | undefined => (d.check && asked.has(id) ? said(id)?.result ?? "unchecked" : undefined);
  const rank = (id: string) => { const m = mark(id); return m ? ORDER.indexOf(m) : ORDER.length; };
  // With an AI's answer in, problems come first and the rest sits behind a tap; the church itself and things outside the 18 figures show once they've been checked.
  const rows = [...(d.check ? d.items.filter((i) => !FIELD_BY_ID[i.id]) : []), ...changed].sort((x, y) => rank(x.id) - rank(y.id));
  const matched = rows.filter((x) => mark(x.id) === "matches"), rest = rows.filter((x) => !mark(x.id)), problems = rows.filter((x) => !matched.includes(x) && !rest.includes(x));
  const row = (f: { id: string; label: string }) => {
    const now = d.report.fields[f.id], field = !!FIELD_BY_ID[f.id];
    return (
      <details key={f.id} className="nest">
        <summary><span>{f.label}<Mark mark={mark(f.id)} /></span>{field && <span className="small">{d.before ? `${show(d.before.fields[f.id])} → ` : ""}{show(now)}</span>}</summary>
        <div className="small">
          <Said mark={mark(f.id)} check={said(f.id)} />
          {now && <p>{STATUS_LABEL[now.status]} · {now.year ?? d.report.fiscal_year}</p>}
          {now?.method && <p><b>Method:</b> {now.method}</p>}
          {now?.note && <p><b>Note:</b> {now.note}</p>}
          <Links sources={field ? now?.sources ?? [] : d.items.find((i) => i.id === f.id)?.sources ?? []} />
          {now && !now.sources?.length && typeof now.value === "number" && (now.own_photo ? <p>Counted from their own photo, so there is no link.</p> : <p className="err-msg">No source link.</p>)}
        </div>
      </details>
    );
  };
  const send = (accept: boolean) => act(async () => { await call("review/decide", { id, code: d.code, accept, note }); refreshMe(); done(); });
  return (
    <div className="card sheet">
      <div className="head"><h2>{c.name}</h2><button className="x" onClick={done} aria-label="Close">×</button></div>
      <p className="small muted" style={{ marginTop: 0 }}>
        {c.street_address ? `${c.street_address}, ` : ""}{c.city}, {c.region} · from {d.username ?? "a deleted account"} · {d.before ? "changes a church on the site" : "new church"}
      </p>
      {d.asked && <p className="small">Asked for: <b>{d.asked}</b></p>}
      {d.lost.length > 0 && <p className="banner">This would remove {d.lost.length} {d.lost.length === 1 ? "figure" : "figures"} now on the site: {d.lost.map((k) => FIELDS.find((f) => f.id === k)?.label ?? k).join(", ")}.</p>}
      {d.warnings.length > 0 && <details className="nest" open><summary>Labels to fix · {d.warnings.length}</summary><div className="small"><ul>{d.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div></details>}
      <p className="small">{d.after.found} of {d.after.total} figures found{d.before ? `, was ${d.before.found}` : ""} · {d.after.stage} · earns <b>{d.points.amount} points</b> ({d.points.reason})</p>
      {d.check && <CheckSummary check={d.check} marks={d.items.map((i) => mark(i.id)!)} />}
      {d.status === "waiting" && <AskAi key={d.check?.at ?? ""} id={d.id} slug={d.slug} again={!!d.check} done={reload} />}
      <h3>What changes · {changed.length}</h3>
      {d.check ? <>
        {problems.map(row)}
        {matched.length > 0 && <details className="nest group"><summary>Matches · {matched.length}</summary><div>{matched.map(row)}</div></details>}
        {rest.length > 0 && <details className="nest group"><summary>Nothing to check · {rest.length}</summary><div>{rest.map(row)}</div></details>}
      </> : rows.map(row)}
      {!d.before && d.same_city.length > 0 && <details className="nest"><summary>Already in {c.city} · {d.same_city.length}</summary><div className="small">Make sure it isn&apos;t one of these under another name: {d.same_city.join("; ")}.</div></details>}
      <details className="nest"><summary>The whole file</summary><div><pre className="small">{JSON.stringify(d.report, null, 2)}</pre></div></details>
      <label style={{ display: "block", marginTop: 12 }}>Note to them<span className="muted small"> · needed if you send it back</span><textarea className="prose" rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} /></label>
      <div className="actions" style={{ margin: "12px 0 0" }}>
        <button className="btn" disabled={busy} onClick={() => send(true)}>Put it on the site</button>
        <button className="btn ghost" disabled={busy || !note.trim()} onClick={() => send(false)}>Send it back</button>
      </div>
      {actError && <p className="err-msg" role="alert">{actError}</p>}
    </div>
  );
}

const invite = (c: ChurchPick) => ({
  subject: `${c.name} on OpenTithe`,
  message: `Hello,

This message is from OpenTithe, a free tool filled in by volunteers. It gathers what is already public about church finances and shows where each figure came from.

There's a page about ${c.name} here:
${c.url}

Every figure on it is an estimate, and some are missing. If something is wrong, or you'd like to share your own report, reply to this email. Your response will be shown next to the figures, unedited.

There's no need to do anything if you'd rather not.

Thank you,
OpenTithe`,
});

function Compose({ draft, churches, canSend, done }: { draft: Partial<Msg>; churches: ChurchPick[]; canSend: boolean; done: () => void }) {
  const [id, setId] = useState(draft.kind === "out" ? draft.id : undefined);
  const [to, setTo] = useState(draft.email ?? "");
  const [church, setChurch] = useState(draft.church_slug ?? "");
  const [isInvite, setInvite] = useState(draft.topic === "invite");
  const [subject, setSubject] = useState(draft.subject ?? "");
  const [message, setMessage] = useState(draft.body ?? "");
  const [ask, setAsk] = useState(false);
  const { busy, error, act } = useAct();
  const save = async () => { const r = await call<{ id: string }>("review/draft", { id, to, church, subject, message, invite: isInvite }); setId(r.id); return r.id; };
  return (
    <div className="card form sheet">
      <div className="head"><h2>{ask ? "Send this email?" : "Write an email"}</h2><button className="x" onClick={done} aria-label="Close">×</button></div>
      {ask ? (
        <>
          <p style={{ margin: 0 }}>To <b>{to}</b></p>
          <p style={{ margin: 0 }}><b>{subject}</b></p>
          <pre>{message}</pre>
          <div className="actions" style={{ margin: 0 }}>
            <button className="btn" disabled={busy} onClick={() => act(async () => { await call("review/send", { id, to, subject, message }); done(); })}>{busy ? "Sending…" : "Send it"}</button>
            <button className="btn ghost" disabled={busy} onClick={() => setAsk(false)}>Go back</button>
          </div>
        </>
      ) : (
        <>
          <label>Church<select value={church} onChange={(e) => setChurch(e.target.value)}><option value="">None</option>{churches.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>
          {church && !message && <button className="btn ghost" onClick={() => { const c = churches.find((x) => x.slug === church)!; const t = invite(c); setSubject(t.subject); setMessage(t.message); setInvite(true); }}>Use the invitation to respond</button>}
          <label>To<input type="email" value={to} onChange={(e) => setTo(e.target.value)} placeholder="The church's public office address" maxLength={200} /></label>
          <label>Subject<input type="text" value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} /></label>
          <label>Message<textarea className="prose" rows={12} value={message} onChange={(e) => setMessage(e.target.value)} maxLength={10000} /></label>
          <div className="actions" style={{ margin: 0 }}>
            {canSend && <button className="btn" disabled={busy || !to || !subject || !message} onClick={() => act(async () => { await save(); setAsk(true); })}>Review and send</button>}
            <button className="btn ghost" disabled={busy} onClick={() => act(async () => { await save(); done(); })}>Save draft</button>
            {id && <button className="btn ghost" disabled={busy} onClick={() => act(async () => { await call("review/draft-delete", { id }); done(); })}>Delete draft</button>}
          </div>
          {!canSend && <p className="small muted" style={{ margin: 0 }}>Email isn&apos;t connected, so this can be saved but not sent.</p>}
        </>
      )}
      {error && <p className="err-msg" role="alert">{error}</p>}
    </div>
  );
}

const KIND = { form: "Contact form", in: "Email", out: "Sent" };

function Messages({ churches, changed }: { churches: ChurchPick[]; changed: () => void }) {
  const { data, error, reload } = useLoad<Mail>("review/messages");
  const [write, setWrite] = useState<Partial<Msg> | null>(null);
  const [gone, setGone] = useState<string | null>(null);
  const again = async () => { await reload(); await refreshMe(); changed(); };
  const { busy, error: actError, act } = useAct();
  const on = data?.mail_on;
  // Opening this tab is what looks in the mailbox; nothing runs in the background.
  useEffect(() => { if (on) act(async () => { 
    let r: { added: number; more?: boolean };
    do { r = await call("review/mail-check", {}); if (r.added) await again(); } while (r.more);
  }); }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <p className="err-msg">{error}</p>;
  if (!data) return <p className="muted small">Loading…</p>;
  if (write) return <Compose draft={write} churches={churches} canSend={data.mail_on} done={() => { setWrite(null); reload(); }} />;
  return (
    <>
      <button className="btn" onClick={() => setWrite({})}>Write an email</button>
      <details className="nest"><summary>Email connection · {data.mail_on ? "on" : "off"}</summary><div className="small">
        <p>{data.mail_on ? `Emails go out from ${data.address}. Each one waits for your press; nothing is sent by itself. New replies are fetched when you open this tab.` : "Drafts can be written now. Sending and replies start once the project's mailbox is connected."}</p>
      </div></details>
      {busy && <p className="muted small">Looking for new email…</p>}
      {actError && <p className="err-msg" role="alert">{actError}</p>}
      {data.messages.length === 0 && <p className="card">No messages yet.</p>}
      {data.messages.map((m) => (
        <details key={m.id} className="nest" onToggle={(e) => { if ((e.target as HTMLDetailsElement).open && m.state === "new") call("review/read", { id: m.id }).then(again).catch(() => {}); }}>
          <summary><span>{m.state === "new" && <span className="dot" style={{ background: "var(--accent)", marginRight: 6 }} />}{m.kind === "out" ? `To ${m.email}` : m.name || m.email || "No name"}<span className="small muted"> · {m.subject}</span></span><span className="small muted" style={{ marginLeft: "auto", paddingRight: 8, whiteSpace: "nowrap" }}>{m.state === "draft" ? "Draft" : m.state === "sending" ? "Not confirmed" : day(m.sent_at ?? m.created_at)}</span></summary>
          <div className="small">
            <p className="muted">{KIND[m.kind]}{m.email ? ` · ${m.email}` : ""}{m.church_slug ? <> · <Link href={`/church/${m.church_slug}`}>{churches.find((c) => c.slug === m.church_slug)?.name ?? m.church_slug}</Link></> : null}</p>
            <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{m.body}</p>
            {m.state === "sending" ? <>
              <p>The connection broke while this was being sent. Look in the mailbox&apos;s Sent folder: did it go?</p>
              <div style={{ display: "flex", gap: 6 }}>
                <button className="btn sm" disabled={busy} onClick={() => act(async () => { await call("review/settle", { id: m.id, sent: true }); await reload(); })}>It went</button>
                <button className="btn ghost sm" disabled={busy} onClick={() => act(async () => { await call("review/settle", { id: m.id, sent: false }); await reload(); })}>It didn&apos;t, keep the draft</button>
              </div>
            </> : gone === m.id ? <>
              <p><b>Delete this message for good?</b> It can&apos;t be brought back.{m.kind !== "form" && " The copy in the mailbox stays."}</p>
              <div style={{ display: "flex", gap: 6 }}>
                <button className="btn sm" disabled={busy} onClick={() => act(async () => { await call("review/message-delete", { id: m.id }); setGone(null); await again(); })}>Delete it</button>
                <button className="btn ghost sm" onClick={() => setGone(null)}>Keep it</button>
              </div>
            </> : m.state === "draft" ? <button className="btn ghost sm" onClick={() => setWrite(m)}>Open draft</button>
              : <div style={{ display: "flex", gap: 6 }}>
                {m.kind !== "out" && m.email && <button className="btn ghost sm" onClick={() => setWrite({ email: m.email, church_slug: m.church_slug, subject: /^re:/i.test(m.subject ?? "") ? m.subject : `Re: ${m.kind === "form" ? "your message to OpenTithe" : m.subject}` })}>Reply</button>}
                <button className="btn ghost sm" onClick={() => setGone(m.id)}>Delete</button>
              </div>}
          </div>
        </details>
      ))}
    </>
  );
}

function Ideas({ changed }: { changed: () => void }) {
  const { data, error, reload } = useLoad<{ ideas: (Idea & { state: string })[] }>("review/ideas");
  const { busy, error: actError, act } = useAct();
  if (error) return <p className="err-msg">{error}</p>;
  if (!data) return <p className="muted small">Loading…</p>;
  const decide = (id: string, show: boolean) => act(async () => { await call("review/idea", { id, show }); await reload(); changed(); });
  const waiting = data.ideas.filter((i) => i.state === "waiting"), shown = data.ideas.filter((i) => i.state === "shown");
  const row = (i: Idea, isNew: boolean) => (
    <div key={i.id} className="row">
      <strong style={{ overflowWrap: "anywhere" }}>{i.title}</strong>
      {i.detail && <p className="small" style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: "4px 0" }}>{i.detail}</p>}
      <div className="small muted">{i.username ?? "No name"} · {day(i.created_at)}</div>
      <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
        {isNew && <button className="btn sm" disabled={busy} onClick={() => decide(i.id, true)}>Show on the site</button>}
        <button className="btn ghost sm" disabled={busy} onClick={() => decide(i.id, false)}>Delete</button>
      </div>
    </div>
  );
  return (
    <>
      {actError && <p className="err-msg" role="alert">{actError}</p>}
      {waiting.length === 0 && <p className="card">Nothing to check.</p>}
      {waiting.map((i) => row(i, true))}
      {shown.length > 0 && <details className="nest"><summary>On the site · {shown.length}</summary><div>{shown.map((i) => row(i, false))}</div></details>}
    </>
  );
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
      <div className="card form">
        <label>Church<select value={off.has(church) ? "" : church} onChange={(e) => setChurch(e.target.value)}><option value="">Pick one</option>{churches.filter((c) => !off.has(c.slug)).map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></label>
        {church && !off.has(church) && <>
          <label>Reason<span className="muted small"> · optional, only reviewers see it</span><input type="text" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} /></label>
          <p className="small muted" style={{ margin: 0 }}>It leaves the map, progress, counts, public data and link previews at once. Nothing is deleted, and you can show it again.{preview && " On this test copy, its page may still open."}</p>
          <div className="actions" style={{ margin: 0 }}><button className="btn" disabled={busy} onClick={() => set(church, true)}>{busy ? "Hiding…" : "Hide it"}</button></div>
        </>}
      </div>
      {actError && <p className="err-msg" role="alert">{actError}</p>}
      <h2>Hidden · {data.hidden.length}</h2>
      {data.hidden.map((h) => (
        <div key={h.slug} className="row qrow">
          <div><strong>{h.name}</strong><div className="small muted">{h.place} · hidden {day(h.at)}{h.username ? ` by ${h.username}` : ""}</div>{h.note && <div className="small" style={{ overflowWrap: "anywhere" }}>{h.note}</div>}</div>
          <button className="btn ghost sm" disabled={busy} onClick={() => set(h.slug, false)}>Show again</button>
        </div>
      ))}
    </>
  );
}

const TABS = ["reports", "lookups", "requests", "ideas", "messages", "churches"] as const;
type Tab = (typeof TABS)[number];
const tabOf = (t: string | null): Tab => TABS.find((x) => x === t) ?? "reports";

export default function Review({ churches }: { churches: ChurchPick[] }) {
  const me = useMe();
  const ok = !!me?.user?.reviewer;
  const { data, error, reload } = useLoad<List>(ok ? "review" : null);
  const params = useSearchParams(), wanted = params.get("tab");
  const [tab, setTab] = useState<Tab>(tabOf(wanted));
  useEffect(() => { if (wanted) setTab(tabOf(wanted)); }, [wanted]);
  const [open, setOpen] = useState<string | null>(null);
  const { busy, error: actError, act } = useAct();
  if (!me) return <p className="muted small">Loading…</p>;
  if (!ok) return <p className="card">This page is for the people who check reports. <Link href="/account">Sign in</Link></p>;
  const tabs = [["reports", "Reports", data?.reports.length], ["lookups", "Lookups", data?.lookups], ["requests", "Typed-in requests", data?.requests.length], ["ideas", "Ideas", data?.ideas], ["messages", "Messages", data?.unread], ["churches", "Hide a church", 0]] as const;
  return (
    <>
      <h1>Review desk</h1>
      <div className="seg" role="tablist">{tabs.map(([k, l, n]) => <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setOpen(null); reload(); }}>{l}{n ? ` · ${n}` : ""}</button>)}</div>
      {error && <p className="err-msg">{error}</p>}
      {actError && <p className="err-msg" role="alert">{actError}</p>}
      {tab === "reports" && (open ? <ReportCheck id={open} done={() => { setOpen(null); reload(); }} /> : <>
        {data?.reports.length === 0 && <p className="card">Nothing to check.</p>}
        {data?.reports.map((r) => <button key={r.id} className="row pick" onClick={() => setOpen(r.id)}><strong>{r.name}</strong><span className="small muted">{r.city}, {r.region} · {r.username ?? "a deleted account"} · {day(r.created_at)}</span></button>)}
      </>)}
      {tab === "lookups" && <ReviewFinds changed={reload} />}
      {tab === "requests" && <>
        {data?.requests.length === 0 && <p className="card">Nothing to check.</p>}
        {data?.requests.map((r) => (
          <div key={r.id} className="row qrow">
            <div><strong>{r.name}</strong><div className="small muted">{r.city}, {r.region}{r.website ? <> · <a href={r.website} target="_blank" rel="noopener noreferrer nofollow">website</a></> : null}</div></div>
            <div style={{ display: "flex", gap: 6 }}>
              <button className="btn sm" disabled={busy} onClick={() => act(async () => { await call("review/request", { id: r.id, accept: true }); await reload(); })}>Add</button>
              <button className="btn ghost sm" disabled={busy} onClick={() => act(async () => { await call("review/request", { id: r.id, accept: false }); await reload(); })}>Remove</button>
            </div>
          </div>
        ))}
      </>}
      {tab === "ideas" && <Ideas changed={reload} />}
      {tab === "messages" && <Messages churches={churches} changed={reload} />}
      {tab === "churches" && <Churches churches={churches} first={params.get("church") ?? ""} />}
    </>
  );
}
