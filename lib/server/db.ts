import { createHash } from "node:crypto";
import churches from "@/lib/generated/churches.json";
import { lookupsOf, type Answer } from "@/lib/lookups";
import type { ChurchReport } from "@/lib/types";
import { SAMPLE_CHECK, sampleReports } from "./samples";
import { SCHEMA } from "./schema";
import { codeOf } from "./util";

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Row = Record<string, any>;
export interface Q { query(text: string, params?: unknown[]): Promise<Row[]> }
export interface Db extends Q { tx<T>(fn: (q: Q) => Promise<T>): Promise<T> }

const url = process.env.DATABASE_URL || process.env.POSTGRES_URL || "";

/**
 * live: a real database is connected.
 * preview: a throwaway in-memory database, for trying the site on a preview link. Never used on the live site.
 * off: the live site with no database, so accounts, requests and messages are switched off.
 */
export const MODE: "live" | "preview" | "off" = process.env.VERCEL_ENV === "preview"
  ? "preview" // Even with a database connected, so a test copy can never write to the live site's data.
  : url
    ? "live"
    : process.env.NODE_ENV === "development"
      ? "preview"
      : "off";

export class Off extends Error {}

async function openPostgres(): Promise<Db> {
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: url, max: 3, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10000 });
  // An idle connection the server closes must not take the whole process down.
  pool.on("error", () => {});
  const db: Db = {
    query: async (t, p) => (await pool.query(t, p as any[])).rows,
    async tx(fn) {
      const c = await pool.connect();
      try {
        await c.query("begin");
        const out = await fn({ query: async (t, p) => (await c.query(t, p as any[])).rows });
        await c.query("commit");
        return out;
      } catch (e) {
        await c.query("rollback").catch(() => {});
        throw e;
      } finally {
        c.release();
      }
    },
  };
  await setUp(db);
  return db;
}

const TABLES_NOW = createHash("sha256").update(SCHEMA).digest("hex");
async function isSetUp(q: Q) {
  const [t] = await q.query("select to_regclass('settings') is not null as there");
  return t.there && (await q.query("select v from settings where k = 'schema'"))[0]?.v === TABLES_NOW;
}

/**
 * Creates or updates the tables, but only when their description has changed since it was last done here.
 * Doing it locks the tables for a moment, so doing it at every start would get in the way of people loading pages.
 */
async function setUp(db: Db) {
  for (let tries = 1; !(await isSetUp(db)); tries++) {
    try {
      await db.tx(async (q) => {
        // Servers starting together take turns, and only the first has anything to do.
        await q.query("select pg_advisory_xact_lock(7215501)");
        if (await isSetUp(q)) return;
        // Whoever is reading goes first: give way before the database has to stop one of the two.
        await q.query("set local lock_timeout = '400ms'");
        await q.query(SCHEMA);
        await q.query("insert into settings (k, v) values ('schema', $1) on conflict (k) do update set v = excluded.v", [TABLES_NOW]);
      });
    } catch (e) {
      const busy = ["55P03", "40P01"].includes((e as { code?: string }).code ?? "");
      if (!busy || tries >= 12) throw e;
      await new Promise((r) => setTimeout(r, 100 + Math.random() * 300));
    }
  }
}

async function openMemory(): Promise<Db> {
  const { PGlite } = await import("@electric-sql/pglite");
  const pg = new PGlite();
  await pg.exec(SCHEMA);
  const db: Db = {
    query: async (t, p) => (await pg.query(t, p as any[])).rows as Row[],
    tx: (fn) => pg.transaction((t) => fn({ query: async (s, p) => (await t.query(s, p as any[])).rows as Row[] })) as Promise<any>,
  };
  await seedPreview(db);
  return db;
}

/** A few made-up requests so a preview link has something to try. */
async function seedPreview(q: Q) {
  const rows: [string, string, string, string][] = [
    ["ex1", "Example Baptist Church", "Independence", "MO"],
    ["ex2", "Example Lutheran Church", "Blue Springs", "MO"],
    ["ex3", "Example Bible Church", "Overland Park", "KS"],
  ];
  for (const [id, name, city, region] of rows)
    await q.query("insert into requests (id, name, city, region) values ($1,$2,$3,$4)", [id, name, city, region]);
  await q.query(
    "insert into messages (id, kind, topic, name, email, subject, body) values ('exm1','form','church','Example Office','office@example.org','From the contact form','This is a made-up message so you can see how one looks.')",
  );
  await q.query(
    "insert into messages (id, kind, topic, church_slug, name, subject, body) values ('exm2','form','correction','woods-chapel-umc-lees-summit-mo','Example Reader','A figure is wrong','This is a made-up correction so you can see how one looks.')",
  );
  await q.query("insert into ideas (id, title, detail, state) values ('exi1','Example: let me sort the queue by city','This is a made-up idea so you can see how one looks.','shown'), ('exi2','Example: show when each figure was last checked',null,'waiting')");
  await q.query("insert into users (id, username, pass_hash, recovery_hash) values ('exu1','demo-visitor','-','-'), ('exu2','demo-checker','-','-')");
  // Two reports to check. The first already has an AI's answer, so its results show without running one.
  for (const { id, report } of sampleReports(churches as unknown as ChurchReport[]))
    await q.query("insert into submissions (id, user_id, slug, report, ai_check) values ($1,'exu1',$2,$3::jsonb,$4::jsonb)",
      [id, report.slug, JSON.stringify(report), id === "exs1" ? JSON.stringify({ code: codeOf(id, report), checks: SAMPLE_CHECK, user_id: "exu2", at: new Date().toISOString() }) : null]);
  // One lookup in each state, all made up, on one church page: done by two people, waiting for a second, and two answers that differ.
  const church = (churches as unknown as ChurchReport[]).find((r) => r.slug === "st-pauls-episcopal-church-lees-summit-mo");
  if (!church) return;
  const looks = lookupsOf(church);
  const note = "This is a made-up answer so you can see how one looks.";
  const add = async (id: string, field: string, user: string, status: string, answer: Partial<Answer>, more: { checks?: string; flag?: string; done?: boolean } = {}) => {
    const look = looks.find((l) => l.field === field);
    if (!look) return;
    await q.query(
      `insert into finds (id, church_slug, lookup, kind, user_id, answer, status, checks, flag, visitor, decided_by, verified_at) values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8,$9,'example','example', case when $10::boolean then now() end)`,
      [id, church.slug, look.key, look.kind, user, JSON.stringify({ found: false, rows: [], url: look.url, note, title: look.title, field, ...answer }), status, more.checks ?? null, more.flag ?? null, !!more.done]);
  };
  const seen = { found: true, seen: "2026-12-20", rows: [{ what: "Cameras or camera angles", amount: 2 }, { what: "Stage lights", amount: 12 }, { what: "Speakers", amount: 4 }] };
  await add("exf1", "production_tech", "exu1", "accepted", seen, { done: true });
  await add("exf2", "production_tech", "exu2", "accepted", seen, { checks: "exf1" });
  await add("exf3", "contributions", "exu1", "accepted", {});
  await add("exf4", "debt_total", "exu1", "accepted", {});
  await add("exf5", "debt_total", "exu2", "waiting", { found: true, quote: "Made-up line", rows: [{ what: "Example Bank", amount: 100000, when: "2010-05-01" }] }, { checks: "exf4", flag: "different" });
}

const g = globalThis as unknown as { __otdb?: Promise<Db> };

export function getDb(): Promise<Db> {
  if (MODE === "off") throw new Off();
  if (!g.__otdb) {
    g.__otdb = MODE === "live" ? openPostgres() : openMemory();
    // If the first connection fails, let the next request try again.
    g.__otdb.catch(() => { g.__otdb = undefined; });
  }
  return g.__otdb;
}
