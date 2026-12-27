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

/** Takes a column and an index away, so the set-up has a real change to make while people are on the site. */
async function anOlderVersion() {
  await db.query("drop table if exists kept; create temp table kept as select id, ai_check from submissions where ai_check is not null");
  await db.query("alter table submissions drop column ai_check; drop index blocked_fold; delete from settings where k = 'schema'");
}
async function putBack() { await db.query("update submissions s set ai_check = k.ai_check from kept k where k.id = s.id"); }

/**
 * Starts every server at the same moment and loads pages from each one until all of them have answered enough.
 * Meanwhile people keep loading pages from the site that's already running, and others read several tables at a time.
 * With a backup, something also reads every table and stays on them for over a second, again and again.
 */
async function round(firstPort, backup = false) {
  const from = log().length, bad = []; let busy = true, reads = 0, pages = 0, slowest = 0;
  const load = async (port, path) => {
    // A cookie from an account that's gone makes the server ask the database.
    const at = Date.now(), r = await fetch(`http://localhost:${port}${path}`, { headers: { cookie: "ot_session=gone" } });
    await r.text(); pages++; slowest = Math.max(slowest, Date.now() - at); if (r.status !== 200) bad.push(`${port}${path}: ${r.status}`);
  };
  const again = async (what, every) => { while (busy) { try { await what(); } catch (e) { bad.push(`someone reading: ${e.message}`); } await wait(every); } };
  const readers = await Promise.all(Array.from({ length: 6 }, connect)), keeper = await connect();
  const reading = readers.map(async (c, i) => {
    const asks = ["select 1 from submissions s left join users u on u.id = s.user_id left join points p on p.submission_id = s.id limit 5", "select 1 from points p join users u on u.id = p.user_id left join finds f on f.id = p.find_id limit 5", "select 1 from users u left join finds f on f.user_id = u.id left join submissions s on s.user_id = u.id limit 5"];
    while (busy) { try { await c.query("begin"); await c.query(asks[(i + reads) % 3]); await c.query(asks[(i + reads + 1) % 3]); await c.query("commit"); reads++; } catch (e) { bad.push(`a reader: ${e.message}`); await c.query("rollback"); } }
    await c.end();
  });
  for (const path of ["/api/v1/me", "/api/v1/queue", "/api/v1/leaders", "/queue"]) reading.push(again(() => load(3000, path), 25));
  if (backup) reading.push(again(async () => {
    await keeper.query("begin transaction isolation level repeatable read, read only");
    for (const t of ["users", "submissions", "points", "finds", "blocked_names", "requests"]) await keeper.query(`select count(*) from ${t}`);
    await wait(1200); await keeper.query("commit");
  }, 1500));
  const servers = Array.from({ length: SERVERS }, (_, i) => {
    const port = firstPort + i, p = spawn("node", ["node_modules/next/dist/bin/next", "start", "-p", String(port)], { stdio: ["ignore", "pipe", "pipe"] });
    const s = { port, p, said: "" }; p.stdout.on("data", (d) => { s.said += d; }); p.stderr.on("data", (d) => { s.said += d; });
    return s;
  });
  process.on("exit", () => servers.forEach((s) => s.p.kill()));
  await Promise.all(servers.map(async ({ port }) => {
    for (let i = 0; ; i++) { try { await fetch(`http://localhost:${port}/robots.txt`); break; } catch { if (i > 300) throw new Error(`${port} never started`); await wait(100); } }
    for (let i = 0; i < 5; i++) await Promise.all(["/api/v1/me", "/api/v1/queue", "/api/v1/leaders", "/api/v1/lookups", "/", "/queue", "/progress", "/church/austin-stone-austin-tx"].map((path) => load(port, path)));
  }));
  busy = false; await Promise.all(reading); await keeper.end();
  servers.forEach((s) => s.p.kill()); await wait(1500);
  const said = log().slice(from);
  for (const s of servers) if (/deadlock|lock timeout/i.test(s.said)) bad.push(`${s.port} said: ${s.said.slice(0, 600)}`);
  return { errors: bad.length, pages, slowest, reads, setups: said.split("create table if not exists users").length - 1, gaveWay: said.split("ERROR:  canceling statement due to lock timeout").length - 1, deadlocks: said.split("deadlock detected").length - 1, bad: [...new Set(bad)].slice(0, 6) };
}

const before = await everything(), rounds = [];
for (let i = 0; i < 10; i++) {
  await anOlderVersion();
  const r = await round(3200 + i * 10, i > 6); rounds.push(r); await putBack();
  console.log(`Update ${i + 1}, four servers at once${i > 6 ? " during a backup" : ""}: ${JSON.stringify(r)}`);
  assert.deepEqual(await everything(), before, "the data or the tables changed");
}
const later = await round(3300);
console.log(`Four servers at once, nothing to update: ${JSON.stringify(later)}`);
assert.deepEqual(await everything(), before, "the data changed");
await db.query("alter system reset log_statement"); await db.query("select pg_reload_conf()"); await db.end();
for (const r of [...rounds, later]) { assert.deepEqual(r.bad, []); assert.equal(r.errors + r.deadlocks, 0); assert.ok(r.reads > 100); }
for (const r of rounds) assert.ok(r.setups >= 1);
// Holding several tables at once made it start over up to 48 times in one update. One at a time it hardly ever has to.
assert.ok(rounds.reduce((n, r) => n + r.gaveWay, 0) <= 15, "the set-up kept getting in people's way");
assert.equal(later.setups, 0, "a database that was already set up was set up again");
console.log(`Starting works: ${rounds.length} updates to the tables while people loaded ${rounds.reduce((n, r) => n + r.pages, 0)} pages, with no errors, and the data stays as it was.`);
process.exit(0);
