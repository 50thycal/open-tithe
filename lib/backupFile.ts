import { createCipheriv, createDecipheriv, createECDH, createHash, hkdfSync, randomBytes } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";

/**
 * A backup file is locked with the public half of a key. The other half, which opens it, is made in a reviewer's browser,
 * shown to them once and never sent anywhere. So neither the site nor whoever keeps the files can read one.
 * P-256 key agreement with a new key for every file, HKDF-SHA256, then AES-256-GCM.
 */
export interface PublicKey { x: string; y: string }
export interface Head { v: 1; made: string; key: string; from: string; iv: string }

const point = (k: PublicKey) => Buffer.concat([Buffer.from([4]), Buffer.from(k.x, "base64url"), Buffer.from(k.y, "base64url")]);
const nameOf = (raw: Buffer) => createHash("sha256").update(raw).digest("hex").slice(0, 8);
export const keyName = (k: PublicKey) => nameOf(point(k));

/** Refuses anything that isn't a real point on the curve. */
export function goodKey(v: unknown): v is PublicKey {
  const k = v as PublicKey;
  if (!k || [k.x, k.y].some((s) => typeof s !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(s))) return false;
  try { const e = createECDH("prime256v1"); e.generateKeys(); e.computeSecret(point(k)); return true; } catch { return false; }
}

const secret = (shared: Buffer, from: Buffer) => Buffer.from(hkdfSync("sha256", shared, from, "opentithe backup v1", 32));

export function lock(data: unknown, key: PublicKey, made = new Date().toISOString()): Buffer {
  const once = createECDH("prime256v1"), from = once.generateKeys(), iv = randomBytes(12);
  const head: Head = { v: 1, made, key: keyName(key), from: from.toString("base64url"), iv: iv.toString("base64url") };
  const top = Buffer.from(JSON.stringify(head) + "\n");
  const c = createCipheriv("aes-256-gcm", secret(once.computeSecret(point(key)), from), iv);
  c.setAAD(top);
  return Buffer.concat([top, c.update(gzipSync(JSON.stringify(data))), c.final(), c.getAuthTag()]);
}

export function readHead(file: Buffer): { head: Head; top: Buffer } {
  const end = file.indexOf(10);
  try {
    const head = JSON.parse(file.subarray(0, end).toString()) as Head;
    if (head.v === 1 && head.from && head.iv) return { head, top: file.subarray(0, end + 1) };
  } catch { /* said below */ }
  throw new Error("That isn't a backup file from this site.");
}

/** Opens a file with the key a reviewer saved. */
export function unlock(file: Buffer, saved: string): { head: Head; data: unknown } {
  const { head, top } = readHead(file);
  const d = Buffer.from(saved.trim().replace(/^otb-/, ""), "base64url");
  if (d.length !== 32) throw new Error("That key doesn't look right. It starts with otb- and has 47 characters.");
  const mine = createECDH("prime256v1");
  mine.setPrivateKey(d);
  if (nameOf(mine.getPublicKey()) !== head.key) throw new Error(`That's a different key. This file needs the one named ${head.key}.`);
  const from = Buffer.from(head.from, "base64url"), body = file.subarray(top.length);
  const c = createDecipheriv("aes-256-gcm", secret(mine.computeSecret(from), from), Buffer.from(head.iv, "base64url"));
  c.setAAD(top);
  c.setAuthTag(body.subarray(-16));
  return { head, data: JSON.parse(gunzipSync(Buffer.concat([c.update(body.subarray(0, -16)), c.final()])).toString()) };
}

/** What a copy holds, in the order it has to go back in. Sign-ins, counters and map searches are left out. */
export const TABLES = ["users", "requests", "submissions", "published", "finds", "points", "messages", "ideas", "hidden_churches", "blocked_names", "settings"] as const;
export type Copy = { tables: Record<string, Record<string, unknown>[]> };
