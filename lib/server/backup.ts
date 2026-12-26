import { goodKey, keyName, lock, TABLES, type Copy, type PublicKey } from "@/lib/backupFile";
import type { Db, Q } from "./db";
import { repository } from "./github";
import { Say } from "./util";

const setting = async <T>(q: Q, k: string): Promise<T | null> => { const [r] = await q.query("select v from settings where k = $1", [k]); return r ? (JSON.parse(r.v) as T) : null; };
const keep = (q: Q, k: string, v: unknown) => q.query("insert into settings (k, v) values ($1,$2) on conflict (k) do update set v = excluded.v", [k, JSON.stringify(v)]);

/** For the desk: whether copies are being made, and when the last one was stored. */
export async function status(q: Q) {
  const key = await setting<PublicKey & { at: string }>(q, "backup:key");
  const last = await setting<{ at: string; bytes: number }>(q, "backup:last");
  return { possible: !!repository(), key: key ? { name: keyName(key), at: key.at } : null, last };
}

/** Keeps the half of a reviewer's key that locks. The half that opens never reaches the site. */
export async function setKey(q: Q, body: Record<string, unknown>) {
  const key = { x: body.x, y: body.y };
  if (!goodKey(key)) throw new Say("That key didn't come through properly. Try again.");
  await keep(q, "backup:key", { x: key.x, y: key.y, at: new Date().toISOString() });
  return { ok: true, name: keyName(key) };
}

/** One locked copy of everything people have added, as it stood at a single moment. Null until a key is set. */
export async function makeCopy(db: Db): Promise<Buffer | null> {
  const key = await setting<PublicKey>(db, "backup:key");
  if (!key) return null;
  const tables: Copy["tables"] = {};
  await db.tx(async (q) => {
    await q.query("set transaction isolation level repeatable read, read only");
    for (const t of TABLES)
      // The database writes the rows out itself, so times and numbers go back in exactly as they were.
      tables[t] = (await q.query(`select coalesce(json_agg(t), '[]') as rows from ${t} t${t === "settings" ? " where k not like 'salt:%'" : ""}`))[0].rows;
  });
  return lock({ tables } satisfies Copy, key);
}

export const stored = (q: Q, bytes: number) => keep(q, "backup:last", { at: new Date().toISOString(), bytes });
