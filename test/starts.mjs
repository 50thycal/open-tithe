// Several servers start at once while people load pages, as happens when a link gets shared. Nobody may see an error,
// a database that is already set up may not be set up again, and nothing in it may change.
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import pg from "pg";

const SERVERS = 4, wait = (ms) => new Promise((r) => setTimeout(r, ms));
const connect = async () => { const c = new pg.Client({ connectionString: process.env.DATABASE_URL }); await c.connect(); return c; };
const db = await connect();
const log = () => execFileSync("sh", ["-c", `docker logs ${process.env.POSTGRES_CONTAINER} 2>&1`], { encoding: "utf8", maxBuffer: 1e9 });
await db.query("alter system set log_statement = 'all'"); await db.query("select pg_reload_conf()"); await wait(1500);

/** Everything in every table. Left out: counters and the day's salt, which any visit may add, and the note that the set-up is done. */
async function everything() {
  const { rows } = await db.query("select tablename from pg_tables where schemaname = 'public' and tablename <> 'hits' order by 1"), out = {};
  for (const { tablename: t } of rows) out[t] = (await db.query(`select count(*)::int as n, md5(coalesce(string_agg(t::text, '|' order by t::text), '')) as sum from "${t}" t ${t === "settings" ? "where k <> 'schema' and k not like 'salt:%'" : ""}`)).rows[0];
  out.columns = (await db.query("select table_name, column_name, data_type, is_nullable from information_schema.columns where table_schema = 'public' order by 1, 2")).rows;
  return out;
}

/** Starts every server at the same moment and loads pages from each one until all of them have answered enough. */
async function round(firstPort) {
  const from = log().length, bad = []; let busy = true, reads = 0;
  // People already on the site, reading several tables at a time.
  const readers = await Promise.all(Array.from({ length: 6 }, connect));
  const reading = readers.map(async (c, i) => {
    const asks = ["select 1 from submissions s left join users u on u.id = s.user_id left join points p on p.submission_id = s.id limit 5", "select 1 from points p join users u on u.id = p.user_id left join finds f on f.id = p.find_id limit 5", "select 1 from users u left join finds f on f.user_id = u.id left join submissions s on s.user_id = u.id limit 5"];
    while (busy) { try { await c.query("begin"); await c.query(asks[(i + reads) % 3]); await c.query(asks[(i + reads + 1) % 3]); await c.query("commit"); reads++; } catch (e) { bad.push(`a reader: ${e.message}`); await c.query("rollback"); } }
    await c.end();
  });
  const servers = Array.from({ length: SERVERS }, (_, i) => {
    const port = firstPort + i, p = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(port)], { stdio: ["ignore", "pipe", "pipe"] });
    const s = { port, p, said: "" }; p.stdout.on("data", (d) => { s.said += d; }); p.stderr.on("data", (d) => { s.said += d; });
    return s;
  });
  process.on("exit", () => servers.forEach((s) => s.p.kill()));
  await Promise.all(servers.map(async ({ port }) => {
    const get = async (path) => {
      // A cookie from an account that's gone makes the server ask the database.
      const r = await fetch(`http://localhost:${port}${path}`, { headers: { cookie: "ot_session=gone" } });
      await r.text(); if (r.status !== 200) bad.push(`${port}${path}: ${r.status}`);
    };
    for (let i = 0; ; i++) { try { await fetch(`http://localhost:${port}/robots.txt`); break; } catch { if (i > 300) throw new Error(`${port} never started`); await wait(100); } }
    for (let i = 0; i < 5; i++) await Promise.all(["/api/v1/me", "/api/v1/queue", "/api/v1/leaders", "/api/v1/lookups", "/", "/queue", "/progress", "/church/austin-stone-austin-tx"].map(get));
  }));
  busy = false; await Promise.all(reading);
  servers.forEach((s) => s.p.kill()); await wait(1500);
  const said = log().slice(from);
  for (const s of servers) if (/deadlock|lock timeout/i.test(s.said)) bad.push(`${s.port} said: ${s.said.slice(0, 600)}`);
  return { bad, reads, setups: said.split("create table if not exists users").length - 1, deadlocks: said.split("deadlock detected").length - 1 };
}

const before = await everything();
await db.query("delete from settings where k = 'schema'"); // As on the first start after this file or the tables change.
const first = await round(3110), later = await round(3120);
console.log(`Four servers at once, not set up yet: ${JSON.stringify(first)}\nFour servers at once, already set up: ${JSON.stringify(later)}`);
assert.deepEqual(await everything(), before, "the data changed");
await db.query("alter system reset log_statement"); await db.query("select pg_reload_conf()"); await db.end();
assert.deepEqual(first.bad, []); assert.deepEqual(later.bad, []);
assert.ok(first.setups >= 1); assert.equal(later.setups, 0, "a database that was already set up was set up again");
assert.equal(first.deadlocks + later.deadlocks, 0);
assert.ok(first.reads > 100 && later.reads > 100);
console.log("Starting works: servers can start together while people load pages, and the data stays as it was.");
process.exit(0);
