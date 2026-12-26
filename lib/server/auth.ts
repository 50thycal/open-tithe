import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import reviewers from "@/data/reviewers.json";
import { MODE, type Db, type Q, type Row } from "./db";
import { limit, newId, Say, sha, token } from "./util";

export interface User { id: string; username: string; points: number; reviewer: boolean; renamed?: boolean }
export const COOKIE = "ot_session";
export const SESSION_DAYS = 30;

const RESERVED = new Set(["admin", "administrator", "opentithe", "open-tithe", "moderator", "support", "maintainer", "maintainers", "reviewer", "church", "staff", "anonymous", "demo-user", "demo-checker", "demo-visitor", "former-volunteer", "system", "root"]);

function derive(secret: string, salt: Buffer): Promise<Buffer> {
  return new Promise((ok, no) =>
    scrypt(secret.normalize("NFKC"), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))));
}
export async function hashSecret(secret: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("base64url")}.${(await derive(secret, salt)).toString("base64url")}`;
}
export async function checkSecret(secret: string, stored: string | undefined): Promise<boolean> {
  // An unknown name does the same work, so timing doesn't reveal which names exist.
  const [salt, key] = (stored ?? "AAAAAAAAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA").split(".");
  const got = await derive(secret, Buffer.from(salt, "base64url"));
  const want = Buffer.from(key, "base64url");
  return !!stored && got.length === want.length && timingSafeEqual(got, want);
}

const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "");
function recoveryCode(): string {
  const abc = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  // 20 characters from 31 is about 99 bits. Values past 247 are skipped so every letter is equally likely.
  let out = "";
  while (out.length < 20) for (const b of randomBytes(32)) if (b < 248 && out.length < 20) out += abc[b % 31];
  return out.match(/.{5}/g)!.join("-");
}

/**
 * A name alone never makes a reviewer: a deleted username can be registered again by anyone. Each entry also
 * says when the role was given, and only an account made before that moment has it.
 */
export function isReviewer(username: string, createdAt: Date | string): boolean {
  return MODE === "preview" || isListed(username, createdAt);
}

/** Whether the list names this account. With no date, whether the list has the name at all, so nobody can be renamed into it. */
export function isListed(username: string, createdAt?: Date | string): boolean {
  // REVIEWERS holds name@time pairs, such as "sam@2027-01-31T18:00:00Z". A pair without a valid time gives nothing.
  const extra = (process.env.REVIEWERS ?? "").split(",").map((s) => { const [name, before] = s.trim().split("@"); return { username: name, created_before: before }; });
  return [...reviewers, ...extra].some((r) => r.username === username && (createdAt === undefined || new Date(createdAt).getTime() < Date.parse(r.created_before)));
}

/** "Bad_name", "bad-name" and "badname" count as one name when it comes to blocking. */
export const fold = (name: string) => name.replace(/[-_]/g, "");
const reserved = (name: string) => RESERVED.has(name) || name.startsWith("demo-");

/** Free to use: nobody has it, it isn't kept for the site, and no reviewer blocked it. */
export async function nameFree(q: Q, name: string): Promise<boolean> {
  return !reserved(name) && !(await q.query("select 1 from users where username = $1 union all select 1 from blocked_names where fold = $2", [name, fold(name)])).length;
}

/** The account behind a name. After a reviewer's rename, the old name still leads to it. */
async function byName(q: Q, name: string): Promise<Row | undefined> {
  return (await q.query(
    `select id, pass_hash, recovery_hash from users where username = $1
      union all select u.id, u.pass_hash, u.recovery_hash from blocked_names b join users u on u.id = b.user_id where b.name = $1 limit 1`, [name]))[0];
}

export function cleanUsername(v: unknown): string {
  const s = typeof v === "string" ? v.trim().toLowerCase() : "";
  if (!/^[a-z0-9](?:[a-z0-9_-]{1,18})[a-z0-9]$/.test(s)) throw new Say("Pick a username of 3 to 20 letters, numbers, - or _.");
  return s;
}
function password(v: unknown): string {
  if (typeof v !== "string" || v.length < 10) throw new Say("Use a password of at least 10 characters.");
  if (v.length > 200) throw new Say("Use a password under 200 characters.");
  return v;
}

async function startSession(q: Q, userId: string): Promise<string> {
  const t = token();
  await q.query("insert into sessions (token_hash, user_id, expires_at) values ($1,$2, now() + make_interval(days => $3))", [sha(t), userId, SESSION_DAYS]);
  return t;
}

export async function signUp(db: Db, visitor: string, body: Record<string, unknown>) {
  const name = cleanUsername(body.username);
  const pass = password(body.password);
  if (reserved(name)) throw new Say("That username is taken. Try another.");
  if (pass.toLowerCase() === name) throw new Say("Pick a password that isn't your username.");
  await limit(db, `signup:${visitor}`, 5, 3600);
  await limit(db, "signup:all", 300, 86400);
  if (!(await nameFree(db, name))) throw new Say("That username is taken. Try another.");
  const code = recoveryCode();
  const [ph, rh] = [await hashSecret(pass), await hashSecret(cleanCode(code))];
  const id = newId();
  const made = await db.query("insert into users (id, username, pass_hash, recovery_hash) values ($1,$2,$3,$4) on conflict (username) do nothing returning id", [id, name, ph, rh]);
  if (!made.length) throw new Say("That username is taken. Try another.");
  return { session: await startSession(db, id), recovery: code };
}

export async function logIn(db: Db, visitor: string, body: Record<string, unknown>) {
  const name = typeof body.username === "string" ? body.username.trim().toLowerCase().slice(0, 40) : "";
  const pass = typeof body.password === "string" ? body.password.slice(0, 200) : "";
  await limit(db, `login:${visitor}`, 30, 600);
  await limit(db, `login:${visitor}:${name}`, 8, 600);
  await limit(db, `login-name:${name}`, 60, 3600);
  const u = await byName(db, name);
  if (!(await checkSecret(pass, u?.pass_hash)) || !u) throw new Say("That username and password don't match.", 401);
  return { session: await startSession(db, u.id) };
}

export async function recover(db: Db, visitor: string, body: Record<string, unknown>) {
  const name = typeof body.username === "string" ? body.username.trim().toLowerCase().slice(0, 40) : "";
  const code = typeof body.code === "string" ? cleanCode(body.code.slice(0, 60)) : "";
  const pass = password(body.password);
  await limit(db, `recover:${visitor}`, 8, 3600);
  await limit(db, `recover-name:${name}`, 20, 3600);
  const u = await byName(db, name);
  if (!(await checkSecret(code, u?.recovery_hash)) || !u) throw new Say("That username and recovery code don't match.", 401);
  const next = recoveryCode();
  const [ph, rh] = [await hashSecret(pass), await hashSecret(cleanCode(next))];
  const session = await db.tx(async (q) => {
    // The old code must still be the stored one, so one code can't be used twice at the same moment.
    const ok = await q.query("update users set pass_hash = $2, recovery_hash = $3 where id = $1 and recovery_hash = $4 returning id", [u.id, ph, rh, u.recovery_hash]);
    if (!ok.length) throw new Say("That recovery code was just used.", 409);
    await q.query("delete from sessions where user_id = $1", [u.id]);
    return startSession(q, u.id);
  });
  return { session, recovery: next };
}

/** Preview links only: a throwaway account in one tap, in a database that is wiped when the preview sleeps. */
export async function previewSignIn(db: Db) {
  if (MODE !== "preview") throw new Say("Not found.", 404);
  const id = newId();
  await db.query("insert into users (id, username, pass_hash, recovery_hash) values ($1,$2,'-','-')", [id, `tester-${id.slice(0, 4)}`]);
  return { session: await startSession(db, id) };
}

export async function userFrom(q: Q, cookie: string | undefined): Promise<User | null> {
  if (!cookie) return null;
  const [u] = await q.query(
    `select u.id, u.username, u.created_at, u.renamed_at > now() - interval '30 days' as renamed, coalesce((select sum(amount) from points p where p.user_id = u.id), 0)::int as points
       from sessions s join users u on u.id = s.user_id where s.token_hash = $1 and s.expires_at > now()`,
    [sha(cookie)],
  );
  return u ? { id: u.id, username: u.username, points: u.points, reviewer: isReviewer(u.username, u.created_at), ...(u.renamed ? { renamed: true } : {}) } : null;
}

export const logOut = (q: Q, cookie: string) => q.query("delete from sessions where token_hash = $1", [sha(cookie)]);

/** Removes the account. Reports it added stay on the site, credited to "former-volunteer". Returns the pages that changed. */
export async function deleteAccount(db: Db, user: User): Promise<string[]> {
  // Reports would have nobody to check them, so stepping down comes first.
  if (user.reviewer && MODE === "live") throw new Say("This is a reviewer account. Take it off the reviewer list first.");
  return db.tx((q) => eraseUser(q, user));
}

/** Changes the name on reports already on the site. Returns their pages. */
export async function recredit(q: Q, from: string, to: string): Promise<string[]> {
  const rows = await q.query("select slug, report from published where report->'contributions' @> $1::jsonb", [JSON.stringify([{ by: from }])]);
  for (const r of rows) {
    for (const c of r.report.contributions) if (c.by === from) c.by = to;
    await q.query("update published set report = $2::jsonb where slug = $1", [r.slug, JSON.stringify(r.report)]);
  }
  return rows.map((r) => r.slug as string);
}

/** Pages that name this person next to a lookup. */
export const creditedPages = async (q: Q, id: string): Promise<string[]> =>
  (await q.query("select distinct church_slug from finds where user_id = $1 and status = 'accepted'", [id])).map((f) => f.church_slug as string);

export async function eraseUser(q: Q, user: { id: string; username: string }): Promise<string[]> {
  const reports = await recredit(q, user.username, "former-volunteer");
  await q.query("delete from submissions where user_id = $1 and status <> 'accepted'", [user.id]);
  await q.query("delete from finds where user_id = $1 and status = 'waiting'", [user.id]);
  const pages = await creditedPages(q, user.id);
  await q.query("update requests set claimed_until = null where claimed_by = $1", [user.id]);
  await q.query("delete from users where id = $1", [user.id]);
  return [...new Set([...reports, ...pages])];
}
