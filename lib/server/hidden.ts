import { getAny, getEvery } from "@/lib/data";
import type { User } from "./auth";
import type { Q } from "./db";
import { Say, text } from "./util";

/** Churches a reviewer has taken off the site. Everything about them is kept, so they can be shown again. */
export async function listHidden(q: Q) {
  const rows = await q.query("select h.slug, h.note, h.at, u.username from hidden_churches h left join users u on u.id = h.hidden_by order by h.at desc");
  const all = new Map((await getEvery()).map((r) => [r.slug, r.church]));
  return { hidden: rows.map((h) => { const c = all.get(h.slug); return { ...h, name: c?.name ?? h.slug, place: c ? `${c.city}, ${c.region}` : "" }; }) };
}

export async function setHidden(q: Q, user: User, body: Record<string, unknown>): Promise<{ slug: string }> {
  const slug = String(body.slug ?? "");
  if (body.hide !== true) {
    await q.query("delete from hidden_churches where slug = $1", [slug]);
    return { slug };
  }
  if (!(await getAny(slug))) throw new Say("Pick a church first.");
  await q.query("insert into hidden_churches (slug, note, hidden_by) values ($1,$2,$3) on conflict (slug) do nothing", [slug, text(body.note, 500, "the reason") || null, user.id]);
  return { slug };
}
