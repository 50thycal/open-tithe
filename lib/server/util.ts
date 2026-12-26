import { createHash, randomBytes, randomUUID } from "node:crypto";
import { canon } from "@/lib/same";
import { STATES } from "@/lib/states";
import type { Q } from "./db";

/** An error whose message is meant for the person using the site. */
export class Say extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

export const newId = () => randomUUID();
export const sha = (s: string) => createHash("sha256").update(s).digest("hex");
/**
 * Names one exact version of one sent-in report. It changes with any change to what was sent, so a
 * check or a decision made on an older copy can be told apart and refused.
 */
export const codeOf = (id: string, report: unknown) => `${sha(id).slice(0, 8)}-${sha(canon(report)).slice(0, 16)}`;
export const token = () => randomBytes(32).toString("base64url");

export function text(v: unknown, max: number, label: string, required = false): string {
  const s = typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim() : "";
  if (required && !s) throw new Say(`Fill in ${label}.`);
  if (s.length > max) throw new Say(`Keep ${label} under ${max} characters.`);
  return s;
}

/** A state code from the dropdown, such as "MO". */
export function usState(v: unknown): string {
  const s = text(v, 80, "the state", true).toUpperCase();
  if (!Object.hasOwn(STATES, s)) throw new Say("Pick the state from the list.");
  return s;
}

export function email(v: unknown, required = false): string {
  const s = text(v, 200, "the email address", required);
  if (s && !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]{2,}$/.test(s)) throw new Say("That email address doesn't look right.");
  return s;
}

export function webUrl(v: unknown): string | null {
  const s = text(v, 300, "the website");
  if (!s) return null;
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`);
    if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) throw 0;
    return u.href;
  } catch {
    throw new Say("That website address doesn't look right.");
  }
}

/**
 * Counts one hit and refuses when a window is full. Addresses are never stored:
 * the key is a hash with a random salt that changes every day.
 */
export async function limit(q: Q, key: string, max: number, seconds: number): Promise<void> {
  const bucket = Math.floor(Date.now() / 1000 / seconds);
  const [r] = await q.query(
    "insert into hits (key, bucket, n) values ($1,$2,1) on conflict (key, bucket) do update set n = hits.n + 1 returning n",
    [`${key}:${seconds}`, bucket],
  );
  if (r.n > max) throw new Say("That's a lot of tries in a short time. Wait a while, then try again.", 429);
}

/**
 * The same, counted in this server's memory, for pages that shouldn't wake the database. Several servers can run at once
 * and each keeps its own count, so it's a brake and not an exact number. The address is scrambled with a key that is gone when the server stops.
 */
const seen = new Map<string, number>(), memoryKey = token();
export function brake(name: string, ip: string, each: number, all: number, seconds: number): void {
  const bucket = Math.floor(Date.now() / 1000 / seconds), end = `:${name}:${bucket}`;
  if (seen.size > 5000) seen.clear();
  for (const [who, max] of [[sha(memoryKey + ip).slice(0, 24), each], ["all", all]] as const) {
    const n = (seen.get(who + end) ?? 0) + 1;
    seen.set(who + end, n);
    if (n > max) throw new Say("That's a lot of lookups in a short time. Wait a while, then try again.", 429);
  }
}

export const ipOf = (req: Request) => req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";

/** Forgets yesterday's counters and salts, and sign-ins that have run out. */
export async function tidy(q: Q): Promise<void> {
  const day = new Date().toISOString().slice(0, 10);
  const old = await q.query("delete from settings where k like 'salt:%' and k <> $1 returning k", [`salt:${day}`]);
  if (old.length) await q.query("delete from hits");
  await q.query("delete from sessions where expires_at < now()");
}

export async function visitorKey(q: Q, ip: string): Promise<string> {
  const day = new Date().toISOString().slice(0, 10);
  const made = await q.query("insert into settings (k, v) values ($1, $2) on conflict (k) do nothing returning v", [`salt:${day}`, token()]);
  if (made.length) {
    // First change of the day: forget the old salts and counters.
    await tidy(q);
    return sha(made[0].v + ip).slice(0, 32);
  }
  const [r] = await q.query("select v from settings where k = $1", [`salt:${day}`]);
  return sha((r?.v ?? day) + ip).slice(0, 32);
}
