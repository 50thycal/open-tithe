import { gunzipSync, gzipSync } from "node:zlib";
import { revalidateTag, unstable_cache } from "next/cache";
import { getDb, MODE, type Db } from "./db";

/**
 * What everyone sees is read from the database once and kept, so a visitor without an account never wakes it.
 * The free database sleeps when nobody asks it anything, and only its hours awake count against its monthly allowance.
 * Every change made on the site throws the kept copy away at once. The hour is only a safety net,
 * for something changed straight in the database.
 */
export const HOUR = 3600;
/** A new deployment starts with nothing kept, so deploying again always shows what the database holds. */
const DEPLOYMENT = process.env.VERCEL_DEPLOYMENT_ID ?? "local";

export type Kept = "churches" | "lists";

export function kept<T>(name: Kept, read: (db: Db) => Promise<T>): () => Promise<T> {
  // Packed small, because the host doesn't keep anything over 2 MB.
  const load = unstable_cache(async () => gzipSync(JSON.stringify(await read(await getDb()))).toString("base64"), ["opentithe", name, DEPLOYMENT], { tags: [`opentithe:${name}`], revalidate: HOUR });
  // A test copy's throwaway database lives inside one server, so there's nothing worth sharing between them.
  return async () => (MODE === "live" ? JSON.parse(gunzipSync(Buffer.from(await load(), "base64")).toString()) : JSON.parse(JSON.stringify(await read(await getDb())))) as T;
}

export const forget = (name: Kept) => revalidateTag(`opentithe:${name}`, { expire: 0 });
