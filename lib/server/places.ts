import type { Db } from "./db";
import { stateCode, STATES } from "@/lib/states";
import { limit, Say, text, usState } from "./util";

// Church search uses OpenStreetMap's public Nominatim service within its usage policy:
// one request a second for the whole site, an identifying User-Agent, cached answers,
// no search-as-you-type, and attribution next to the results. Set CHURCH_SEARCH=off
// to stop using it; people can then only type a church in by hand.
const BASE = "https://nominatim.openstreetmap.org/search";
const AGENT = "OpenTithe/1.0 (+https://opentithe.vercel.app/contact)";

export interface Place { osm_ref: string; name: string; city: string; region: string; country: string; lat: number; lng: number; website: string | null; street?: string }

/* eslint-disable @typescript-eslint/no-explicit-any */
export function toPlaces(raw: any[]): Place[] {
  const out: Place[] = [];
  for (const r of raw) {
    const a = r.address ?? {};
    const x = r.extratags ?? {};
    const isChurch = (r.category === "amenity" && r.type === "place_of_worship") || (r.category === "building" && ["church", "cathedral", "chapel"].includes(r.type));
    if (!isChurch || (x.religion && x.religion !== "christian")) continue;
    const name = String(r.name ?? "").trim();
    const city = a.city ?? a.town ?? a.village ?? a.hamlet ?? a.municipality ?? a.suburb ?? a.county;
    const region = a.state ?? a.region ?? a.county;
    if (!name || !city || !region) continue;
    const site = String(x.website ?? x["contact:website"] ?? x.url ?? "");
    out.push({
      osm_ref: `${String(r.osm_type)[0]}${r.osm_id}`,
      name: name.slice(0, 160), city: String(city).slice(0, 120), region: stateCode(region) ?? String(region).slice(0, 80),
      country: String(a.country_code ?? "us").toUpperCase(),
      lat: Number(r.lat), lng: Number(r.lon),
      website: /^https?:\/\/\S+$/i.test(site) ? site.slice(0, 300) : null,
      street: [a.house_number, a.road].filter(Boolean).join(" ") || undefined,
    });
  }
  return out;
}

export async function searchPlaces(db: Db, visitor: string, body: Record<string, unknown>): Promise<{ places: Place[]; off?: boolean }> {
  const name = text(body.name, 120, "the church's name", true), city = text(body.city, 120, "the city", true), region = usState(body.region);
  const q = `${name}, ${city}, ${STATES[region]}`.toLowerCase().replace(/\s+/g, " ");
  await limit(db, `search:${visitor}`, 20, 600);
  const [hit] = await db.query("select refs from searches where q = $1 and at > now() - interval '30 days'", [q]);
  if (hit) return { places: hit.refs as Place[] };
  if (process.env.CHURCH_SEARCH === "off") return { places: [], off: true };

  // One outside request a second for the whole site: take the next free second, or give up politely.
  const now = Math.floor(Date.now() / 1000);
  const [slot] = await db.query(
    `insert into settings (k, v) values ('osm-slot', $1::text)
     on conflict (k) do update set v = greatest(settings.v::bigint + 1, $1::bigint)::text
     where settings.v::bigint < $1::bigint + 6 returning v`,
    [String(now)],
  );
  if (!slot) throw new Say("Church search is busy. Try again in a few seconds.", 429);
  const wait = Number(slot.v) * 1000 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));

  let places: Place[];
  try {
    const res = await fetch(`${BASE}?${new URLSearchParams({ q, format: "jsonv2", addressdetails: "1", extratags: "1", limit: "10" })}`, {
      headers: { "User-Agent": AGENT, "Accept-Language": "en" }, signal: AbortSignal.timeout(8000), cache: "no-store",
    });
    if (!res.ok) throw new Error(`status ${res.status}`);
    // The state was picked, not guessed, so a match across the line (Kansas City) is the wrong church.
    places = toPlaces(await res.json()).filter((p) => p.region === region).slice(0, 6);
  } catch (e) {
    console.error("church search failed", (e as Error).message);
    return { places: [], off: true };
  }
  await db.query("insert into searches (q, refs) values ($1, $2::jsonb) on conflict (q) do update set refs = excluded.refs, at = now()", [q, JSON.stringify(places)]);
  for (const p of places)
    await db.query(
      `insert into places (osm_ref, name, city, region, country, lat, lng, website) values ($1,$2,$3,$4,$5,$6,$7,$8)
       on conflict (osm_ref) do update set name = excluded.name, city = excluded.city, region = excluded.region, country = excluded.country, lat = excluded.lat, lng = excluded.lng, website = excluded.website, seen_at = now()`,
      [p.osm_ref, p.name, p.city, p.region, p.country, p.lat, p.lng, p.website],
    );
  return { places };
}
