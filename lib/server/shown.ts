import type { Answer, Kind, PeopleFind } from "@/lib/lookups";
import type { Q } from "./db";

/** Answers the site shows: a second person found the same, or a reviewer chose to show one early. Nothing else leaves the server. */
export async function shownFinds(q: Q): Promise<Map<string, PeopleFind[]>> {
  const rows = await q.query(
    `select f.church_slug, f.lookup, f.kind, f.answer, f.label, f.verified_at, f.created_at, u.username as first, s.username as second, c.id as other
       from finds f left join users u on u.id = f.user_id
       left join finds c on c.checks = f.id and c.status = 'accepted' left join users s on s.id = c.user_id
      where f.checks is null and f.status = 'accepted' and (f.verified_at is not null or f.shown) order by f.created_at`);
  const out = new Map<string, PeopleFind[]>();
  for (const r of rows) {
    const { title, field, ...answer } = r.answer as Answer & { title: string; field: string };
    const find: PeopleFind = {
      lookup: r.lookup, field, title, kind: r.kind as Kind, answer, checked: !!r.verified_at,
      by: [r.first ?? "former-volunteer", ...(r.other ? [r.second ?? "former-volunteer"] : [])],
      date: new Date(r.created_at).toISOString().slice(0, 10), ...(r.label ? { label: r.label } : {}),
    };
    out.set(r.church_slug, [...(out.get(r.church_slug) ?? []), find]);
  }
  return out;
}
