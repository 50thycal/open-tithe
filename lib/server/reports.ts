import { getAny, getEvery, isHidden } from "@/lib/data";
import { completeness, doneChecks, figuresFound, stage, STAGE_LABEL } from "@/lib/metrics";
import { pointsFor } from "@/lib/points";
import { checkItems, checkMessage, checkPrompt, keepChecks, type AiCheck } from "@/lib/reviewCheck";
import { readCheck } from "@/lib/reportFile";
import { canon } from "@/lib/same";
import type { ChurchReport, Contribution } from "@/lib/types";
import { checkReport } from "@/lib/validate";
import type { User } from "./auth";
import type { Db, Q } from "./db";
import { named, reviewCount } from "./finds";
import { unread } from "./messages";
import { codeOf, limit, newId, Say, text } from "./util";

const today = () => new Date().toISOString().slice(0, 10);

/**
 * Makes a sent-in report safe to publish: earlier credits and the church's own response come from the
 * version on the site, and new work is credited to the person who sent it, whatever the file says.
 */
export function prepare(sent: ChurchReport, base: ChurchReport | undefined, username: string): ChurchReport {
  const r = structuredClone(sent);
  delete r.demo;
  delete r.people_found;
  const old = base?.contributions ?? [];
  const seen = new Set(old.map(canon));
  let added: Contribution[] = r.contributions
    .filter((c) => !seen.has(canon(c)) && c.kind !== "church_response")
    .slice(-3)
    .map((c) => ({ ...c, by: username }));
  if (!added.length) added = [{ by: username, kind: "research", date: today() }];
  r.contributions = [...old, ...added];
  r.church_response = base?.church_response ?? { status: "none" };
  r.last_updated = today();
  return r;
}

export async function submit(db: Db, user: User, body: Record<string, unknown>) {
  await limit(db, `submit:${user.id}`, 20, 86400);
  const c = checkReport(body.report);
  if (!c.ok) throw new Say(`This file needs fixes first: ${c.errors.slice(0, 5).join("; ")}`);
  const slug = c.report.slug;
  const base = await getAny(slug);
  if (await isHidden(slug)) throw new Say("This church was taken off the site, so it isn't taking reports right now.");
  if (base?.demo || slug.startsWith("demo-") || c.report.demo) throw new Say("That's one of the made-up example churches, so it can't be changed.");
  let requestId: string | null = null;
  if (typeof body.request_id === "string" && body.request_id) {
    const [r] = await db.query("select id from requests where id = $1 and state = 'open'", [body.request_id]);
    if (!r) throw new Say("That request isn't in the queue any more. Someone may have finished it.", 409);
    requestId = r.id;
  }
  // Sending again before the check replaces the earlier copy.
  await db.query(
    `insert into submissions (id, user_id, request_id, slug, report) values ($1,$2,$3,$4,$5::jsonb)
     on conflict (user_id, slug) where status = 'waiting'
     do update set report = excluded.report, request_id = coalesce(excluded.request_id, submissions.request_id), created_at = now(), ai_check = null`,
    [newId(), user.id, requestId, slug, JSON.stringify(c.report)]);
  return { ok: true };
}

export async function mySubmissions(q: Q, user: User) {
  const subs = await q.query(
    `select s.id, s.slug, s.report->'church'->>'name' as name, s.status, s.note, s.created_at, p.amount, p.reason
       from submissions s left join points p on p.submission_id = s.id where s.user_id = $1 order by s.created_at desc limit 50`, [user.id]);
  const claims = await q.query("select id, name, city, region, claimed_until from requests where claimed_by = $1 and claimed_until > now() and state = 'open' order by claimed_until", [user.id]);
  const finds = await q.query(
    `select f.id, f.church_slug, f.lookup, f.status, f.checks is not null as second, f.verified_at is not null as checked, f.note, f.created_at, p.amount
       from finds f left join points p on p.find_id = f.id where f.user_id = $1 order by f.created_at desc limit 50`, [user.id]);
  return { submissions: subs, claims, finds: await named(finds) };
}

export async function leaders(q: Q) {
  return q.query("select u.username, sum(p.amount)::int as points, count(p.submission_id)::int as reports, count(p.find_id)::int as lookups from points p join users u on u.id = p.user_id group by u.username having sum(p.amount) > 0 order by points desc, u.username limit 25");
}

// ---- Reviewers ----

export async function reviewList(q: Q) {
  const reports = await q.query(
    `select s.id, s.slug, s.report->'church'->>'name' as name, s.report->'church'->>'city' as city, s.report->'church'->>'region' as region, s.created_at, u.username
       from submissions s left join users u on u.id = s.user_id where s.status = 'waiting' order by s.created_at limit 100`);
  const requests = await q.query("select id, name, city, region, website, created_at from requests where state = 'pending' order by created_at limit 100");
  const [i] = await q.query("select count(*)::int as n from ideas where state = 'waiting'");
  return { reports, requests, unread: await unread(q), ideas: i.n, lookups: await reviewCount(q) };
}

export async function reviewOne(q: Q, id: string) {
  const [s] = await q.query(
    `select s.id, s.slug, s.report, s.status, s.created_at, s.ai_check, u.username, a.username as check_by, r.name as asked_name, r.city as asked_city, r.region as asked_region
       from submissions s left join users u on u.id = s.user_id left join users a on a.id = s.ai_check->>'user_id' left join requests r on r.id = s.request_id where s.id = $1`, [id]);
  if (!s) throw new Say("That report isn't there any more.", 404);
  const base = await getAny(s.slug);
  const next = prepare(s.report, base, s.username ?? "former-volunteer");
  const c = checkReport(s.report);
  const info = (r: ChurchReport) => ({ stage: STAGE_LABEL[stage(r)], looked: completeness(r), ...figuresFound(r), left: doneChecks(r).filter((k) => !k.pass).map((k) => k.label) });
  // Figures that would disappear from the live page are the easiest damage to miss.
  const lost = base ? Object.keys(base.fields).filter((k) => typeof base.fields[k].value === "number" && typeof next.fields[k]?.value !== "number") : [];
  const same = (await getEvery()).filter((r) => !r.demo && r.slug !== s.slug && r.church.city.toLowerCase() === next.church.city.toLowerCase()).map((r) => r.church.name);
  const code = codeOf(s.id, s.report);
  const check: AiCheck | null = s.ai_check?.code === code ? { checks: s.ai_check.checks, at: s.ai_check.at, by: s.check_by } : null;
  return {
    code, check, items: checkItems(s.report, base).map(({ id, label, sources }) => ({ id, label, sources })),
    id: s.id, status: s.status, username: s.username, created_at: s.created_at, slug: s.slug,
    asked: s.asked_name ? `${s.asked_name}, ${s.asked_city}, ${s.asked_region}` : null,
    report: next, before: base ? { fields: base.fields, ...info(base) } : null, after: info(next),
    lost, warnings: c.ok ? c.warnings : c.errors, points: pointsFor(base, next), same_city: same,
  };
}

/** What a reviewer gives their own AI. */
export async function reviewPrompt(q: Q, id: string) {
  const [s] = await q.query("select id, slug, report from submissions where id = $1", [id]);
  if (!s) throw new Say("That report isn't there any more.", 404);
  const r = s.report as ChurchReport, code = codeOf(s.id, r);
  return { code, message: checkMessage(r.church.name, `${r.church.city}, ${r.church.region}`, code), full: checkPrompt(r, checkItems(r, await getAny(s.slug)), code) };
}

/** Keeps what the reviewer's AI found, next to the report. It never changes the report or decides anything. */
export async function saveCheck(db: Db, user: User, body: Record<string, unknown>) {
  await limit(db, `ai-check:${user.id}`, 60, 3600);
  const got = readCheck(typeof body.answer === "string" ? body.answer : "");
  if ("error" in got) throw new Say(got.error);
  const answer = JSON.parse(got.text) as { report_code: string };
  const id = String(body.id ?? "");
  const [peek] = await db.query("select slug from submissions where id = $1", [id]);
  if (!peek) throw new Say("That report isn't there any more.", 404);
  const base = await getAny(peek.slug);
  return db.tx(async (q) => {
    const [s] = await q.query("select id, report, status from submissions where id = $1 for update", [id]);
    if (s?.status !== "waiting") throw new Say("That report was already decided.", 409);
    const code = codeOf(s.id, s.report), sent = answer.report_code.trim().toLowerCase();
    if (sent !== code)
      throw new Say(sent.split("-")[0] === code.split("-")[0]
        ? "They've sent a newer version of this report since that check was made. Copy the prompt again and run a new check."
        : "That check is for a different report. Copy the prompt from this page and run it again.", 409);
    const checks = keepChecks(answer, checkItems(s.report, base));
    if (!checks) throw new Say("That answer doesn't say anything about the figures in this report. Ask your AI to follow the format in the prompt.");
    await q.query("update submissions set ai_check = $2::jsonb where id = $1", [id, JSON.stringify({ code, checks, user_id: user.id, at: new Date().toISOString() })]);
    return { ok: true };
  });
}

export async function decide(db: Db, body: Record<string, unknown>) {
  const accept = body.accept === true;
  const note = text(body.note, 1000, "the note", !accept);
  const id = String(body.id ?? "");
  const [peek] = await db.query("select slug from submissions where id = $1", [id]);
  if (!peek) throw new Say("That report isn't there any more.", 404);
  const base = await getAny(peek.slug);
  return db.tx(async (q) => {
    // The first press wins; a second one finds nothing waiting, so points are never given twice.
    const [s] = await q.query("update submissions set status = $2, note = $3, decided_at = now() where id = $1 and status = 'waiting' returning *", [id, accept ? "accepted" : "returned", note || null]);
    if (!s) throw new Say("That report was already decided.", 409);
    // What goes on the site has to be what the reviewer read.
    if (body.code !== codeOf(s.id, s.report)) throw new Say("They sent a newer version while you were reading. Close this report and open it again.", 409);
    if (!accept) return { slug: s.slug as string, accepted: false, points: 0 };
    const [u] = await q.query("select id, username from users where id = $1", [s.user_id]);
    const next = prepare(s.report, base, u?.username ?? "former-volunteer");
    await q.query("insert into published (slug, report) values ($1, $2::jsonb) on conflict (slug) do update set report = excluded.report, updated_at = now()", [s.slug, JSON.stringify(next)]);
    if (s.request_id) await q.query("update requests set state = 'done', church_slug = $2, claimed_until = null where id = $1", [s.request_id, s.slug]);
    const p = pointsFor(base, next);
    if (u && p.amount > 0) await q.query("insert into points (id, user_id, submission_id, amount, reason) values ($1,$2,$3,$4,$5) on conflict (submission_id) do nothing", [newId(), u.id, s.id, p.amount, p.reason]);
    return { slug: s.slug as string, accepted: true, points: u ? p.amount : 0 };
  });
}

export async function decideRequest(db: Db, body: Record<string, unknown>) {
  const ok = await db.query("update requests set state = $2 where id = $1 and state in ('pending','open') returning id", [String(body.id ?? ""), body.accept === true ? "open" : "removed"]);
  if (!ok.length) throw new Say("That request was already decided.", 409);
  return { ok: true };
}
