import { FIELD_BY_ID } from "@/lib/catalog";
import { getAll, getAny, getEvery, isHidden } from "@/lib/data";
import { GEAR, KINDS, lookupsOf, MAX_ROWS, sameAnswer, type Answer, type FindRow, type Kind, type Lookup } from "@/lib/lookups";
import { POINTS } from "@/lib/points";
import type { User } from "./auth";
import { MODE, type Db, type Q, type Row } from "./db";
import { limit, newId, Say, text, webUrl } from "./util";

/**
 * Two people, one after the other, without the second seeing the first answer.
 * First answer -> a reviewer accepts it -> it stays hidden, and the page says one person has answered ->
 * a second person answers -> the same: it goes on the page as checked. Different: a reviewer sees both.
 */

export type State = "open" | "checking" | "one" | "comparing" | "checked";
type Stored = Answer & { title: string; field: string };

const answerOf = (a: Stored): Answer => { const { title: _t, field: _f, ...rest } = a; void _t; void _f; return rest; };

async function lookup(slug: unknown, key: unknown): Promise<{ look: Lookup; slug: string; name: string }> {
  const s = String(slug ?? ""), r = (await isHidden(s)) ? undefined : await getAny(s);
  const look = r && lookupsOf(r).find((l) => l.key === key);
  if (!r || !look) throw new Say("That lookup isn't on the list any more.", 404);
  return { look, slug: r.slug, name: r.church.name };
}

/** Why this person can't be the second one to answer, or "" if they can. */
function whyNotSecond(first: Row, user: User): string {
  if (first.user_id === user.id) return "You gave the first answer, so someone else has to check it.";
  if (first.decided_by === user.id || (user.reviewer && MODE === "live")) return "Reviewers can see the first answer, so someone else has to check it.";
  return "";
}

const stateOf = (first?: Row, second?: Row): State =>
  !first ? "open" : first.status === "waiting" ? "checking" : first.verified_at || first.shown ? "checked" : second ? "comparing" : "one";

/** Where each lookup stands. Says that an answer exists, never what it is. */
export const stateRows = (q: Q) => q.query("select id, church_slug, lookup, status, checks, user_id, verified_at, shown, decided_by from finds where status in ('waiting','accepted')");

export async function states(all: Row[], slug: string | null, user: User | null) {
  const rows = slug == null ? all : all.filter((r) => r.church_slug === slug);
  const out: Record<string, { state: State; mine: boolean; no: string }> = {};
  const shown = new Set((await getAll()).map((r) => r.slug));
  for (const f of rows.filter((r) => !r.checks && shown.has(r.church_slug))) {
    const second = rows.find((r) => r.checks === f.id);
    const state = stateOf(f, second);
    const mine = !!user && (f.user_id === user.id || second?.user_id === user.id);
    out[`${f.church_slug}/${f.lookup}`] = { state, mine, no: user && state === "one" ? whyNotSecond(f, user) : "" };
  }
  return { states: out };
}

const TODAY = () => new Date().toISOString().slice(0, 10);
function day(v: unknown, label: string): string | undefined {
  const s = text(v, 10, label);
  if (!s) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(s)) || s < "1800-01-01" || s > TODAY()) throw new Say(`${label} doesn't look right.`);
  return s;
}
function amount(v: unknown, label: string): number | undefined {
  if (v == null || v === "") return undefined;
  const n = typeof v === "number" ? v : NaN;
  if (!Number.isFinite(n) || n < 0 || n > 1e11) throw new Say(`${label} has to be a plain number.`);
  return Math.round(n * 100) / 100;
}

function clean(look: Lookup, body: Record<string, unknown>): Answer {
  const kind = KINDS[look.kind];
  const found = body.found === true;
  if (!found && body.found !== false) throw new Say("Say whether you found something.");
  const url = webUrl(body.url) ?? look.url;
  const base: Answer = { found, rows: [], url, quote: text(body.quote, 500, "the exact line") || undefined, note: text(body.note, 500, "the note") || undefined };
  if (look.kind === "gear") base.seen = day(body.seen, "The date");
  if (!found) return base;
  const raw = Array.isArray(body.rows) ? (body.rows as Record<string, unknown>[]).slice(0, MAX_ROWS) : [];
  base.rows = raw.map((r): FindRow => {
    const what = text(r?.what, 160, kind.what.toLowerCase(), true);
    const a = kind.amount ? amount(r.amount, kind.amount.replace(/ \(\$\)/, "")) : undefined;
    if (look.kind === "gear") {
      if (!GEAR.includes(what)) throw new Say("That item isn't on the list.");
      if (a == null || !Number.isInteger(a) || a > 2000) throw new Say("Counts have to be whole numbers.");
      return { what, amount: a };
    }
    if (look.kind === "figures" && !FIELD_BY_ID[what]) throw new Say("Pick each figure from the list.");
    if (a == null && ["loans", "grants", "figures"].includes(look.kind)) throw new Say(`Fill in the amount for each ${kind.row}.`);
    let when: string | undefined;
    if (kind.when?.as === "date") when = day(r.when, kind.when.label);
    else if (kind.when) {
      const y = Number(r.when);
      if (r.when != null && r.when !== "") { if (!Number.isInteger(y) || y < 1800 || y > new Date().getFullYear() + 1) throw new Say(`${kind.when.label} has to be a year, like 2025.`); when = String(y); }
    }
    if (!when && ["loans", "figures", "grants"].includes(look.kind)) throw new Say(`Fill in the ${kind.when!.label.toLowerCase()} for each ${kind.row}.`);
    const end = kind.end ? day(r.end, "The release date") : undefined;
    return { what, ...(a != null ? { amount: a } : {}), ...(when ? { when } : {}), ...(end ? { end } : {}) };
  });
  if (!base.rows.length) throw new Say(`Add at least one ${kind.row}, or choose "${kind.nothing}".`);
  if (look.kind === "gear" && !base.seen) throw new Say("Fill in the date of the visit or video.");
  if (look.kind !== "gear" && !base.quote) throw new Say("Copy the exact line you read.");
  if (look.kind === "figures" && body.planned === true) base.planned = true;
  return base;
}

export async function add(db: Db, visitor: string, user: User, body: Record<string, unknown>): Promise<{ state: State; slug?: string; points: number }> {
  const { look, slug } = await lookup(body.slug, body.lookup);
  if (look.hold) throw new Say("That lookup is on hold.");
  const answer = clean(look, body);
  await limit(db, `find:${user.id}`, 30, 86400);
  await limit(db, `find-from:${visitor}`, 60, 86400);
  const stored = JSON.stringify({ ...answer, title: look.title, field: look.field } satisfies Stored);
  try {
    return await db.tx(async (q) => {
      const [first] = await q.query("select * from finds where church_slug = $1 and lookup = $2 and checks is null and status in ('waiting','accepted') for update", [slug, look.key]);
      if (!first) {
        await q.query("insert into finds (id, church_slug, lookup, kind, user_id, answer, visitor) values ($1,$2,$3,$4,$5,$6::jsonb,$7)", [newId(), slug, look.key, look.kind, user.id, stored, visitor]);
        return { state: "checking" as State, points: 0 };
      }
      if (first.status === "waiting") throw new Say("Someone's answer to this one is being checked right now.", 409);
      if (first.verified_at || first.shown) throw new Say("This one is already on the page.", 409);
      const no = whyNotSecond(first, user);
      if (no) throw new Say(no, 409);
      const same = sameAnswer(first.kind as Kind, answerOf(first.answer), answer);
      // One person with two accounts is the easy way to fake a check. Two answers from the same connection on
      // the same day, or a second answer from a brand new account, wait for a reviewer even when they match.
      let flag: string | null = same ? null : "different";
      if (same && MODE === "live") {
        const [u] = await q.query("select created_at > now() - interval '1 day' as fresh from users where id = $1", [user.id]);
        flag = first.visitor === visitor ? "same_place" : u?.fresh && user.points === 0 ? "new_account" : null;
      }
      const id = newId();
      await q.query(
        `insert into finds (id, church_slug, lookup, kind, user_id, answer, visitor, checks, status, flag, decided_at) values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,$10, case when $9 = 'accepted' then now() end)`,
        [id, slug, look.key, look.kind, user.id, stored, visitor, first.id, flag ? "waiting" : "accepted", flag]);
      if (flag) return { state: "comparing" as State, points: 0 };
      await q.query("update finds set verified_at = now() where id = $1", [first.id]);
      await pay(q, user.id, id, "a second person's check");
      return { state: "checked" as State, slug, points: POINTS.lookup };
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new Say("You've already answered this one, or someone just did.", 409);
    throw e;
  }
}

const pay = async (q: Q, userId: string | null, findId: string, reason: string) => {
  if (userId) await q.query("insert into points (id, user_id, find_id, amount, reason) values ($1,$2,$3,$4,$5) on conflict (find_id) do nothing", [newId(), userId, findId, POINTS.lookup, reason]);
};

/** Adds the church's name and the lookup's title for lists. */
export async function named(rows: Row[]) {
  const all = new Map((await getEvery()).map((r) => [r.slug, r]));
  return rows.map((f) => {
    const r = all.get(f.church_slug);
    const look = r && lookupsOf(r).find((l) => l.key === f.lookup);
    return { ...f, church: r?.church.name ?? f.church_slug, title: look?.title ?? f.answer?.title ?? "A lookup" } as Row & { church: string; title: string };
  });
}

export async function reviewCount(q: Q): Promise<number> {
  return (await q.query("select count(*)::int as n from finds where status = 'waiting'"))[0].n;
}

export async function reviewFinds(q: Q, user: User) {
  const rows = await q.query(
    `select f.*, u.username, o.answer as other_answer, o.user_id as other_user, ou.username as other_name
       from finds f left join users u on u.id = f.user_id left join finds o on o.id = f.checks left join users ou on ou.id = o.user_id
      where f.status = 'waiting' or (f.status = 'accepted' and f.checks is null and f.verified_at is null and not f.shown
        and not exists (select 1 from finds c where c.checks = f.id and c.status = 'waiting'))
      order by f.created_at limit 200`);
  const all = new Map((await getEvery()).map((r) => [r.slug, r]));
  const list = (await named(rows)).map((f) => {
    const look = all.get(f.church_slug) && lookupsOf(all.get(f.church_slug)!).find((l) => l.key === f.lookup);
    return {
      id: f.id as string, slug: f.church_slug as string, church: f.church, title: f.title, kind: f.kind as Kind, username: (f.username ?? null) as string | null,
      answer: answerOf(f.answer), created_at: f.created_at as string, flag: f.flag as string | null, status: f.status as string,
      page: look?.url ?? null, write_down: look?.write_down ?? null, minutes: look?.minutes ?? null,
      other: f.checks ? { username: (f.other_name ?? null) as string | null, answer: answerOf(f.other_answer) } : null,
      own: f.user_id === user.id || (!!f.checks && f.other_user === user.id),
    };
  });
  return { waiting: list.filter((f) => f.status === "waiting"), alone: list.filter((f) => f.status === "accepted") };
}

/** A reviewer's choice on one entry. Returns the page to refresh when something on it changed. */
export async function decide(db: Db, user: User, body: Record<string, unknown>): Promise<{ slug?: string }> {
  const id = String(body.id ?? ""), action = String(body.action ?? "");
  return db.tx(async (q) => {
    const [peek] = await q.query("select checks from finds where id = $1", [id]);
    if (!peek) throw new Say("That answer isn't there any more.", 404);
    // Always lock the first answer before the second, so two presses can't cross.
    const [first] = await q.query("select * from finds where id = $1 for update", [peek.checks ?? id]);
    const [f] = peek.checks ? await q.query("select * from finds where id = $1 for update", [id]) : [first];
    const slug = f.church_slug as string;
    if (action === "show") {
      if (f.checks || f.status !== "accepted" || f.verified_at || f.shown || (await q.query("select 1 from finds where checks = $1 and status = 'waiting'", [id])).length) throw new Say("That one can't be shown early.", 409);
      if (f.user_id === user.id) throw new Say("This is your own answer, so it waits for a second person.");
      await q.query("update finds set shown = true where id = $1", [id]);
      return { slug };
    }
    if (f.status !== "waiting") throw new Say("That answer was already decided.", 409);
    if (!f.checks) {
      if (action === "return") {
        const note = text(body.note, 500, "the note", true);
        await q.query("update finds set status = 'returned', note = $2, decided_at = now(), decided_by = $3 where id = $1", [id, note, user.id]);
        return {};
      }
      if (action !== "accept") throw new Say("Pick what to do with it.");
      const label = body.label === "sourced" || body.label === "self_reported" ? body.label : null;
      if (f.kind === "figures" && f.answer.found && !label) throw new Say("Say whose record it is.");
      await q.query("update finds set status = 'accepted', label = $2, decided_at = now(), decided_by = $3 where id = $1", [id, label, user.id]);
      await pay(q, f.user_id, id, "a lookup by hand");
      return {};
    }
    // Two answers. Nobody settles a comparison that their own answer is part of.
    if (action !== "again" && (f.user_id === user.id || first.user_id === user.id)) throw new Say("One of these answers is yours, so ask one more person instead.");
    if (action === "again") {
      await q.query("update finds set status = 'dropped', decided_at = now(), decided_by = $2 where id = $1", [id, user.id]);
      return {};
    }
    if (action === "same") {
      await q.query("update finds set status = 'accepted', decided_at = now(), decided_by = $2 where id = $1", [id, user.id]);
      await q.query("update finds set verified_at = now() where id = $1", [first.id]);
      await pay(q, f.user_id, id, "a second person's check");
      return { slug };
    }
    if (action === "first") {
      await q.query("update finds set status = 'dropped', decided_at = now(), decided_by = $2 where id = $1", [id, user.id]);
      await q.query("update finds set verified_at = now() where id = $1", [first.id]);
      return { slug };
    }
    if (action === "second") {
      // The second answer takes the first one's place, and the points move with it.
      await q.query("update finds set status = 'dropped' where id = $1", [first.id]);
      await q.query("delete from points where find_id = $1", [first.id]);
      await q.query("update finds set checks = null, status = 'accepted', verified_at = now(), label = $3, decided_at = now(), decided_by = $2 where id = $1", [id, user.id, first.label]);
      await pay(q, f.user_id, id, "a lookup by hand");
      return { slug };
    }
    throw new Say("Pick what to do with it.");
  });
}
