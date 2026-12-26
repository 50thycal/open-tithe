import { cleanUsername, creditedPages, eraseUser, fold, isListed, nameFree, recredit, type User } from "./auth";
import type { Db, Q, Row } from "./db";
import { Say } from "./util";

/** Accounts for a reviewer to look through: the newest, or the ones whose name holds what was typed. Never anything about a password. */
export async function listPeople(q: Q, me: User, search: string) {
  const s = search.trim().toLowerCase().slice(0, 20).replace(/[\\%_]/g, "\\$&");
  const rows = await q.query(
    `select u.id, u.username, u.created_at, coalesce((select sum(amount) from points p where p.user_id = u.id), 0)::int as points,
            (select count(*) from submissions s where s.user_id = u.id and s.status = 'accepted')::int as reports,
            (select count(*) from submissions s where s.user_id = u.id and s.status = 'waiting')::int as waiting,
            (select count(*) from finds f where f.user_id = u.id and f.status = 'accepted')::int as lookups
       from users u where u.username like '%' || $1 || '%' order by u.created_at desc limit 30`, [s]);
  const [n] = await q.query("select count(*)::int as n from users");
  const blocked = await q.query("select b.name, b.at, b.user_id is not null as moved from blocked_names b order by b.at desc limit 300");
  return { people: rows.map(({ id, ...r }) => ({ ...r, id, locked: id === me.id ? "yours" : isListed(r.username, r.created_at) ? "reviewer" : null })), total: n.n as number, blocked };
}

/** The account a reviewer picked. Their own and other reviewers' are off limits, so nobody can lock the desk by mistake. */
async function pick(q: Q, me: User, id: unknown): Promise<Row> {
  const [u] = await q.query("select id, username, created_at from users where id = $1 for update", [String(id ?? "")]);
  if (!u) throw new Say("That account isn't there any more.", 404);
  if (u.id === me.id) throw new Say("That's your own account, so it can't be changed here.");
  if (isListed(u.username, u.created_at)) throw new Say("That's a reviewer's account, so it can't be changed here.");
  return u;
}

/** Gives an account another name. The old one is blocked, and still signs its owner in, because there's no email address to tell them. */
export async function rename(db: Db, me: User, body: Record<string, unknown>): Promise<string[]> {
  const to = cleanUsername(body.to);
  try {
    return await db.tx(async (q) => {
      const u = await pick(q, me, body.id);
      if (to === u.username) throw new Say("That's the name it already has.");
      // Their own earlier name may be given back.
      await q.query("delete from blocked_names where name = $1 and user_id = $2", [to, u.id]);
      if (isListed(to) || !(await nameFree(q, to))) throw new Say("That username is taken or blocked. Try another.");
      const pages = await creditedPages(q, u.id);
      const reports = await recredit(q, u.username, to);
      await q.query("update users set username = $2, renamed_at = now() where id = $1", [u.id, to]);
      await q.query("insert into blocked_names (name, fold, user_id) values ($1,$2,$3) on conflict (name) do update set user_id = excluded.user_id, at = now()", [u.username, fold(u.username), u.id]);
      return [...new Set([...reports, ...pages])];
    });
  } catch (e) {
    if ((e as { code?: string }).code === "23505") throw new Say("That username was just taken. Try another.", 409);
    throw e;
  }
}

/** Removes an account the way its owner could: what's already on the site stays, without the name. */
export async function remove(db: Db, me: User, body: Record<string, unknown>): Promise<string[]> {
  return db.tx(async (q) => {
    const u = await pick(q, me, body.id);
    const pages = await eraseUser(q, { id: u.id, username: u.username });
    if (body.block !== false) await q.query("insert into blocked_names (name, fold) values ($1,$2) on conflict (name) do nothing", [u.username, fold(u.username)]);
    return pages;
  });
}

/** Stops a name being used, or allows it again. */
export async function block(q: Q, body: Record<string, unknown>) {
  const name = cleanUsername(body.name);
  if (body.block === false) {
    await q.query("delete from blocked_names where name = $1", [name]);
    return { ok: true };
  }
  if (isListed(name)) throw new Say("That's a reviewer's name, so it can't be blocked.");
  if ((await q.query("select 1 from users where username = $1", [name])).length) throw new Say("Someone has that name now. Rename or remove their account instead.");
  await q.query("insert into blocked_names (name, fold) values ($1,$2) on conflict (name) do nothing", [name, fold(name)]);
  return { ok: true };
}
