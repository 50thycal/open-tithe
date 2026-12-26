import type { User } from "./auth";
import type { Db, Q } from "./db";
import { limit, newId, Say, text } from "./util";

const FIELDS = "i.id, i.title, i.detail, i.created_at, u.username";

/** Ideas a reviewer has put on the site. */
export async function listIdeas(q: Q) {
  return { ideas: await q.query(`select ${FIELDS} from ideas i left join users u on u.id = i.user_id where i.state = 'shown' order by i.created_at desc limit 200`) };
}

/** Everything, for the review desk. */
export async function allIdeas(q: Q) {
  return { ideas: await q.query(`select ${FIELDS}, i.state from ideas i left join users u on u.id = i.user_id order by i.state = 'waiting' desc, i.created_at desc limit 400`) };
}

/** Anyone can send one. It waits for a reviewer, and carries a name only if the sender is signed in and asks for it. */
export async function addIdea(db: Db, visitor: string, user: User | null, body: Record<string, unknown>) {
  if (body.company) return { ok: true }; // Hidden box that only a bot fills in.
  const title = text(body.title, 120, "your idea", true).replace(/\s+/g, " ");
  if (title.length < 5) throw new Say("Write a little more, so it's clear what you mean.");
  const detail = text(body.detail, 2000, "the details");
  await limit(db, `idea:${visitor}`, 10, 86400);
  await limit(db, "idea:all", 400, 86400);
  await db.query("insert into ideas (id, title, detail, user_id) values ($1,$2,$3,$4)", [newId(), title, detail || null, user && body.show_name === true ? user.id : null]);
  return { ok: true };
}

/** Shows a waiting idea, or deletes one for good. */
export async function decideIdea(q: Q, body: Record<string, unknown>) {
  const id = String(body.id ?? "");
  const ok = body.show === true
    ? await q.query("update ideas set state = 'shown' where id = $1 and state = 'waiting' returning id", [id])
    : await q.query("delete from ideas where id = $1 returning id", [id]);
  if (!ok.length) throw new Say("That idea was already decided.", 409);
  return { ok: true };
}
