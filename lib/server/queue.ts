import { getChurch, getEvery, isHidden } from "@/lib/data";
import type { Db, Q, Row } from "./db";
import type { User } from "./auth";
import { limit, newId, Say, text, usState, webUrl } from "./util";

export const CLAIM_DAYS = 3;
const MAX_CLAIMS = 3;

const key = (name: string, city: string) =>
  `${name} ${city}`.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’.]/g, "").replace(/\b(the|of|church|inc)\b/g, " ").replace(/[^a-z0-9]+/g, " ").trim();

function metres(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const r = Math.PI / 180;
  const x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371000;
}

const PUBLIC = `r.id, r.name, r.city, r.region, r.country, r.website, r.created_at, u.username as claimed_by, r.claimed_until,
  exists (select 1 from submissions s where s.request_id = r.id and s.status = 'waiting') as checking`;

/** A claim that has run out no longer counts. Worked out when someone looks, so a kept copy of the list stays right. */
const current = (r: Row): Row => (r.claimed_until && new Date(r.claimed_until) > new Date() ? r : { ...r, claimed_by: null, claimed_until: null });

export async function listQueue(q: Q) {
  const rows = await q.query(
    `select ${PUBLIC} from requests r left join users u on u.id = r.claimed_by where r.state = 'open' order by r.created_at desc limit 300`);
  const [n] = await q.query("select count(*) filter (where state = 'done')::int as done, count(*) filter (where state = 'open')::int as open from requests");
  return { requests: rows, done: n.done as number, open: n.open as number };
}
export const showQueue = (l: Awaited<ReturnType<typeof listQueue>>) => ({ ...l, requests: l.requests.map(current) });

/** Requests that aren't in the queue: still to be looked at, finished, or left out. Whoever asked may come back to the link. */
const PAST = "select id, state, church_slug from requests where state <> 'open'";
export const listPast = (q: Q) => q.query(`${PAST} order by created_at desc limit 2000`);
/** What to tell someone who comes back. A typed-in name isn't repeated, because nobody has looked at it yet. */
export async function past(r: Row | undefined) {
  if (r?.state === "pending") return { past: "pending" };
  const slug = r?.state === "done" && r.church_slug && !(await isGone(r.church_slug)) ? (r.church_slug as string) : null;
  if (slug) return { past: "done", slug };
  throw new Say("That request isn't in the queue any more.", 404);
}
const isGone = async (slug: string) => !(await getChurch(slug));

export async function oneRequest(q: Q, id: string) {
  const [r] = await q.query(`select ${PUBLIC} from requests r left join users u on u.id = r.claimed_by where r.id = $1 and r.state = 'open'`, [id]);
  return r ? current(r) : past((await q.query(`${PAST} and id = $1`, [id]))[0]);
}

/** Adds a church. One picked from the map search goes straight in; one typed by hand waits for a person to look at it. */
export async function addRequest(db: Db, visitor: string, body: Record<string, unknown>) {
  if (body.company) return { state: "pending" }; // Hidden box that only a bot fills in.
  await limit(db, `request:${visitor}`, 10, 86400);
  await limit(db, "request:all", 400, 86400);

  const ref = typeof body.osm_ref === "string" ? body.osm_ref.slice(0, 40) : "";
  let c: { name: string; city: string; region: string; country: string; lat: number | null; lng: number | null; website: string | null };
  if (ref) {
    // Only a place the site's own search returned counts, so nobody can post a made-up one.
    const [p] = await db.query("select * from places where osm_ref = $1", [ref]);
    if (!p) throw new Say("Search for the church again, then pick it.");
    c = { name: p.name, city: p.city, region: p.region, country: p.country, lat: p.lat, lng: p.lng, website: p.website };
  } else {
    c = {
      name: text(body.name, 160, "the church's name", true), city: text(body.city, 120, "the city", true), region: usState(body.region),
      country: "US", lat: null, lng: null, website: webUrl(body.website),
    };
  }

  const k = key(c.name, c.city);
  const known = (await getEvery()).find((r) => !r.demo && (key(r.church.name, r.church.city) === k
    || (c.lat != null && c.lng != null && metres({ lat: c.lat, lng: c.lng }, r.church.location) < 60)));
  if (known && (await isHidden(known.slug))) throw new Say("That church was taken off the site, so it can't be requested right now.");
  if (known) return { state: "known", slug: known.slug, name: known.church.name };
  const queued = (await db.query("select id, name, city, osm_ref, state from requests where state in ('open','pending') and lower(region) = lower($1)", [c.region]))
    .find((r) => (ref && r.osm_ref === ref) || key(r.name, r.city) === k);
  if (queued) return { state: "queued", id: queued.id };

  const state = ref ? "open" : "pending";
  const made = await db.query(
    `insert into requests (id, osm_ref, name, city, region, country, lat, lng, website, state) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
     on conflict (osm_ref) do nothing returning id`,
    [newId(), ref || null, c.name, c.city, c.region, c.country, c.lat, c.lng, c.website, state]);
  if (!made.length) return { state: "queued" };
  return { state, id: made[0].id };
}

export async function claim(db: Db, user: User, id: string) {
  await limit(db, `claim:${user.id}`, 40, 86400);
  await db.tx(async (q) => {
    // Lock the account row, so two taps at once can't pass the limit together.
    await q.query("select id from users where id = $1 for update", [user.id]);
    const [n] = await q.query("select count(*)::int as n from requests where claimed_by = $1 and claimed_until > now() and state = 'open' and id <> $2", [user.id, id]);
    if (n.n >= MAX_CLAIMS) throw new Say(`You can hold ${MAX_CLAIMS} churches at a time. Finish or let go of one first.`);
    const ok = await q.query(
      `update requests set claimed_by = $1, claimed_until = now() + make_interval(days => $3)
        where id = $2 and state = 'open' and (claimed_until is null or claimed_until <= now() or claimed_by = $1) returning id`,
      [user.id, id, CLAIM_DAYS]);
    if (!ok.length) throw new Say("Someone else just picked that one up.", 409);
  });
  return oneRequest(db, id);
}

export async function release(db: Db, user: User, id: string) {
  await db.query("update requests set claimed_until = null, claimed_by = null where id = $1 and claimed_by = $2", [id, user.id]);
  return { ok: true };
}
