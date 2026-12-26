import { getAny } from "@/lib/data";
import type { Db, Q, Row } from "./db";
import { MailError, mailOn, publicAddress, readInbox, sendMail } from "./mail";
import { email, limit, newId, Say, text } from "./util";

export const TOPICS = { question: "Question", church: "I'm from this church", correction: "A figure is wrong", other: "Something else" } as const;

export async function contact(db: Db, visitor: string, body: Record<string, unknown>) {
  if (body.company) return { ok: true }; // Hidden box that only a bot fills in.
  const topic = String(body.topic ?? "") in TOPICS ? String(body.topic) : "other";
  const msg = text(body.message, 5000, "your message", true);
  if (msg.length < 10) throw new Say("Write a little more, so it's clear what you mean.");
  const from = email(body.email);
  const name = text(body.name, 100, "your name");
  const slug = typeof body.church === "string" && (await getAny(body.church)) ? body.church : null;
  await limit(db, `contact:${visitor}`, 5, 3600);
  await limit(db, "contact:all", 300, 86400);
  await db.query("insert into messages (id, kind, topic, church_slug, name, email, subject, body) values ($1,'form',$2,$3,$4,$5,$6,$7)",
    [newId(), topic, slug, name || null, from || null, TOPICS[topic as keyof typeof TOPICS], msg]);
  return { ok: true };
}

export async function listMessages(q: Q) {
  const messages = await q.query("select id, kind, topic, church_slug, name, email, subject, body, state, created_at, sent_at from messages order by coalesce(sent_at, created_at) desc limit 200");
  return { messages, mail_on: mailOn(), address: publicAddress() };
}

export const markRead = (q: Q, body: Record<string, unknown>) =>
  q.query("update messages set state = 'read' where id = $1 and state = 'new'", [String(body.id ?? "")]).then(() => ({ ok: true }));

export async function saveDraft(db: Db, body: Record<string, unknown>) {
  const to = email(body.to, true);
  const subject = text(body.subject, 200, "the subject", true).replace(/\s+/g, " ");
  const msg = text(body.message, 10000, "the message", true);
  const slug = typeof body.church === "string" && (await getAny(body.church)) ? body.church : null;
  const topic = body.invite === true && slug ? "invite" : null;
  const id = typeof body.id === "string" && body.id ? body.id : newId();
  const ok = await db.query(
    `insert into messages (id, kind, topic, church_slug, email, subject, body, state) values ($1,'out',$2,$3,$4,$5,$6,'draft')
     on conflict (id) do update set topic = excluded.topic, church_slug = excluded.church_slug, email = excluded.email, subject = excluded.subject, body = excluded.body
     where messages.kind = 'out' and messages.state = 'draft' returning id`, [id, topic, slug, to, subject, msg]);
  if (!ok.length) throw new Say("That message was already sent.", 409);
  return { id };
}

export async function deleteDraft(q: Q, body: Record<string, unknown>) {
  await q.query("delete from messages where id = $1 and kind = 'out' and state = 'draft'", [String(body.id ?? "")]);
  return { ok: true };
}

/** Removes one message for good. A draft has its own button, and one that may still be going out has to be settled first. */
export async function deleteMessage(q: Q, body: Record<string, unknown>) {
  const gone = await q.query("delete from messages where id = $1 and state in ('new','read','sent') returning id", [String(body.id ?? "")]);
  if (!gone.length) throw new Say("That message isn't there any more.", 404);
  return { ok: true };
}

export const unread = async (q: Q): Promise<number> => (await q.query("select count(*)::int as n from messages where state = 'new' and kind in ('form','in')"))[0].n;

/** Sends one saved draft, on a reviewer's press. Nothing on the site sends email by itself. */
export async function sendDraft(db: Db, body: Record<string, unknown>) {
  if (!mailOn()) throw new Say("Email isn't connected yet, so this stays a draft.");
  await limit(db, "mail:out", 50, 86400);
  const id = String(body.id ?? "");
  const [m] = await db.query("update messages set state = 'sending', sent_at = now() where id = $1 and kind = 'out' and state = 'draft' returning *", [id]);
  if (!m) throw new Say("That message was already sent.", 409);
  // What was on screen must be what goes out.
  if (m.email !== body.to || m.subject !== body.subject || m.body !== body.message) {
    await backToDraft(db, id);
    throw new Say("This draft changed. Open it again before you send it.", 409);
  }
  const [last] = await db.query("select message_id from messages where kind = 'in' and lower(email) = lower($1) and message_id is not null order by created_at desc limit 1", [m.email]);
  try {
    await sendMail({ id: m.id, to: m.email, subject: m.subject, text: m.body, replyTo: last?.message_id });
  } catch (e) {
    console.error("send failed", (e as Error).message);
    if (e instanceof MailError && e.kind === "unsure")
      throw new Say("The connection broke while sending, so it may or may not have gone. Look in the mailbox's Sent folder, then say which under Messages.", 502);
    await backToDraft(db, id);
    throw new Say("The mailbox didn't take it. It's still a draft, so you can try again.", 502);
  }
  return markSent(db, m);
}

const backToDraft = (q: Q, id: string) => q.query("update messages set state = 'draft', sent_at = null where id = $1 and state = 'sending'", [id]);

async function markSent(q: Q, m: Row): Promise<{ ok: true; slug?: string }> {
  await q.query("update messages set state = 'sent' where id = $1", [m.id]);
  if (m.topic === "invite" && m.church_slug) {
    const r = await getAny(m.church_slug);
    if (r && !r.demo && (r.church_response?.status ?? "none") === "none") {
      const today = new Date().toISOString().slice(0, 10);
      const next = { ...r, church_response: { status: "invited", date: today }, last_updated: today };
      await q.query("insert into published (slug, report) values ($1,$2::jsonb) on conflict (slug) do update set report = excluded.report, updated_at = now()", [r.slug, JSON.stringify(next)]);
      return { ok: true, slug: r.slug };
    }
  }
  return { ok: true };
}

/** After a send that broke halfway, a reviewer looks in the mailbox and says whether it went. Never resent by itself. */
export async function settle(db: Db, body: Record<string, unknown>) {
  const [m] = await db.query("select * from messages where id = $1 and kind = 'out' and state = 'sending' and sent_at < now() - interval '1 minute'", [String(body.id ?? "")]);
  if (!m) throw new Say("That message is already sorted out, or still being sent. Look again in a minute.", 409);
  if (body.sent === true) return markSent(db, m);
  await backToDraft(db, m.id);
  return { ok: true };
}

/** Brings in email that reached the project's mailbox. Runs when a reviewer opens Messages. */
export async function checkMail(db: Db) {
  if (!mailOn()) return { ok: true, added: 0 };
  await limit(db, "mail:check", 120, 3600);
  const [s] = await db.query("select v from settings where k = 'mail:inbox'");
  let got: Awaited<ReturnType<typeof readInbox>>;
  try {
    got = await readInbox(s ? JSON.parse(s.v) : null);
  } catch (e) {
    console.error("mail check failed", (e as Error).message);
    throw new Say("Couldn't look in the mailbox just now. What's shown may be missing the newest email.", 502);
  }
  let added = 0;
  await db.tx(async (q) => {
    for (const m of got.mail) {
      const [prior] = await q.query("select church_slug from messages where kind = 'out' and state = 'sent' and church_slug is not null and lower(email) = lower($1) order by sent_at desc limit 1", [m.from]);
      const made = await q.query(
        "insert into messages (id, kind, church_slug, name, email, subject, body, provider_id, message_id) values ($1,'in',$2,$3,$4,$5,$6,$7,$8) on conflict (provider_id) do nothing returning id",
        [newId(), prior?.church_slug ?? null, m.name || null, m.from || null, m.subject || "(no subject)", m.text || "(no text)", `${got.box}:${m.uid}`, m.message_id]);
      added += made.length;
    }
    await q.query("insert into settings (k, v) values ('mail:inbox', $1) on conflict (k) do update set v = excluded.v", [JSON.stringify({ box: got.box, uid: got.uid })]);
  });
  return { ok: true, added, more: got.more };
}
