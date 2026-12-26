// Counts what one visitor costs the database: a new person with no account opens five pages in a real Chrome,
// and every statement the database server logs meanwhile is counted. The free database sleeps when nobody asks it anything.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import pg from "pg";
import { openChrome, until, wait } from "./chrome.mjs";

const BASE = process.env.BASE ?? "http://localhost:3000", MOST = process.env.MOST === undefined ? 0 : Number(process.env.MOST);
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query("alter system set log_statement = 'all'"); await db.query("select pg_reload_conf()");
await wait(1500);
const mark = async (m) => { await db.query(`select '${m}'`); await wait(1500); };
const log = () => execFileSync("sh", ["-c", `docker logs ${process.env.POSTGRES_CONTAINER} 2>&1`], { encoding: "utf8", maxBuffer: 1e9 });

const { cmd, run } = await openChrome(9444, "1280,900");
await cmd("Page.enable"); await cmd("Runtime.enable");
const pages = [["/", "churches started"], ["/map", ""], ["/progress", "Leaderboard"], ["/church/austin-stone-austin-tx", "Needs a person"], ["/queue", "Requested"]];
// Once without counting, as an earlier visitor would have. The first one after a change does cost about ten calls.
for (const p of [...pages.map(([p]) => p), "/api/v1/leaders"]) await fetch(BASE + p);
await wait(6000);
const name = `count-${Date.now()}`;
await mark(`${name}-start`);
const each = [];
for (const [p, words] of pages) {
  const before = log().length;
  await cmd("Page.navigate", { url: BASE + p });
  await until(`${p} shows`, () => run(`location.pathname === ${JSON.stringify(p)} && document.readyState === "complete" && document.querySelector("main, .explorer, body").innerText.includes(${JSON.stringify(words)}) && !!document.querySelector("header .acct") && !document.querySelector("main")?.innerText.includes("Loading…")`));
  await wait(1500);
  each.push([p, (log().slice(before).match(/LOG: {2}(execute|statement)/g) ?? []).length]);
}
await mark(`${name}-end`);
// The last line is cut off at this test's own mark, so it isn't counted.
const all = log(), said = all.slice(all.indexOf(`${name}-start`), all.lastIndexOf(`${name}-end`)).split("\n").slice(0, -1).filter((l) => /LOG: {2}(execute|statement)/.test(l) && !l.includes(name));
await db.query("alter system reset log_statement"); await db.query("select pg_reload_conf()");
await db.end();
console.log(`Five pages, one visitor with no account: ${said.length} database calls. ${each.map(([p, n]) => `${p} ${n}`).join(", ")}`);
if (said.length > MOST) { console.log(said.slice(0, 40).join("\n")); assert.fail(`at most ${MOST} were expected`); }
process.exit(0);
