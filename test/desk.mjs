// The review desk's People and Backup sections, a restore into a second database, and the security settings on every page.
// Runs in a real Chrome against a running copy of the site, after the other tests have filled it.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";
import pg from "pg";
import { TABLES, unlock } from "../lib/backupFile.ts";
import { openChrome, until, wait } from "./chrome.mjs";

const BASE = process.env.BASE ?? "http://localhost:3000", tag = randomBytes(3).toString("hex");
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
const { dir, cmd, run } = await openChrome(9555, "1280,900");
await cmd("Page.enable"); await cmd("Runtime.enable"); await cmd("Network.enable");
const text = () => run(`document.querySelector("main").innerText`);
const says = (what) => until(`the page says "${what}"`, async () => (await text()).includes(what));
const button = (label) => until(`the button "${label}" works`, () => run(`(() => { const b = [...document.querySelectorAll("main button")].find((b) => b.innerText.trim() === ${JSON.stringify(label)} && !b.disabled); b?.click(); return !!b; })()`));
const summary = (label) => until(`"${label}" opens`, () => run(`(() => { const s = [...document.querySelectorAll("main summary")].find((s) => s.innerText.includes(${JSON.stringify(label)})); s?.click(); return !!s; })()`));
const type = (label, value) => until(`"${label}" takes text`, () => run(`(() => { const i = [...document.querySelectorAll("main label")].find((l) => l.innerText.trim().startsWith(${JSON.stringify(label)}))?.querySelector("input"); if (!i) return false; Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(i, ${JSON.stringify(value)}); i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`));

// Every page: the headers are there, and nothing the page needs is blocked by them.
await cmd("Page.addScriptToEvaluateOnNewDocument", { source: `window.blocked = []; document.addEventListener("securitypolicyviolation", (e) => window.blocked.push(e.violatedDirective + " " + e.blockedURI));` });
const clean = async (p) => assert.deepEqual(await run(`window.blocked`), [], `blocked on ${p}`);
const every = ["/", "/map", "/progress", "/queue", "/church/austin-stone-austin-tx", "/submit", "/contact", "/ideas", "/about", "/agents", "/fields", "/sources", "/protocol", "/terms", "/privacy", "/account", "/review", "/no-such-page"];
for (const p of [...every, "/api/churches", "/api/v1/me", "/agent.md", "/og/austin-stone-austin-tx"]) {
  const h = (await fetch(BASE + p)).headers;
  assert.match(h.get("content-security-policy") ?? "", /frame-ancestors 'none'/, p);
  assert.deepEqual([h.get("x-content-type-options"), h.get("x-frame-options"), h.get("referrer-policy")], ["nosniff", "DENY", "strict-origin-when-cross-origin"], p);
}
let tiles = false;
for (const p of every) {
  await cmd("Page.navigate", { url: BASE + p });
  await until(`${p} loads`, () => run(`location.pathname === ${JSON.stringify(p)} && document.readyState === "complete" && !!document.querySelector("header .acct")`));
  if (p === "/map") {
    await until("the map asks for its pictures", () => run(`[...document.querySelectorAll("img.leaflet-tile")].some((i) => i.src.startsWith("https://tile.openstreetmap.org/"))`));
    for (let i = 0; i < 40 && !tiles; i++) { tiles = await run(`[...document.querySelectorAll("img.leaflet-tile")].some((i) => i.complete && i.naturalWidth > 0)`); await wait(250); }
  }
  await wait(400);
  await clean(p);
}
const picture = await fetch(`${BASE}/og/austin-stone-austin-tx`);
assert.match(picture.headers.get("content-type"), /^image\//);

// Signed in as the reviewer the first test made.
const post = (path, body, headers = {}) => fetch(`${BASE}/api/v1/${path}`, { method: "POST", headers: { origin: BASE, "content-type": "application/json", "x-real-ip": "192.0.2.9", ...headers }, body: JSON.stringify(body) });
const pass = randomBytes(12).toString("hex"), old = `rude-${tag}`, next = `kind-${tag}`;
assert.equal((await post("signup", { username: old, password: pass })).status, 200);
const cookie = randomBytes(24).toString("base64url");
await db.query("insert into sessions (token_hash, user_id, expires_at) select $1, id, now() + interval '1 hour' from users where username = 'casey'", [createHash("sha256").update(cookie).digest("hex")]);
await cmd("Network.setCookie", { url: BASE, name: "ot_session", httpOnly: true, path: "/", value: cookie });
await cmd("Page.navigate", { url: `${BASE}/review` });
await button("Manage"); await summary("People");
await type("Find a username", "casey"); await summary("casey"); await says("your own account");
await type("Find a username", old); await summary(old);
await button("Rename"); await says("Their reports and points stay"); await type("New username", next); await button("Rename it");
await says(next);
assert.equal((await db.query("select 1 from users where username = $1", [next])).rows.length, 1);
await until("the renamed person is open", async () => { if ((await text()).includes("Joined")) return true; await run(`[...document.querySelectorAll("main summary")].find((s) => s.innerText.includes(${JSON.stringify(next)}))?.click()`); return false; });
await button("Remove"); await says("Remove this account for good?");
assert.equal((await db.query("select 1 from users where username = $1", [next])).rows.length, 1);
await button("Remove it");
await until("it's gone", async () => (await db.query("select 1 from users where username = $1", [next])).rows.length === 0);
await summary("Blocked names"); await says(next);

// Backup: the key is made and shown here, and only the half that locks reaches the site.
await summary("Backup"); await says("No copies are being made yet");
// GitHub's part is played by this test: it signs the note the daily job would carry.
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 }), other = generateKeyPairSync("rsa", { modulusLength: 2048 });
const issuer = new URL(process.env.BACKUP_TEST_ISSUER);
createServer((q, r) => r.end(q.url === "/.well-known/jwks" ? JSON.stringify({ keys: [{ ...publicKey.export({ format: "jwk" }), kid: "one", alg: "RS256" }] }) : "{}")).listen(Number(issuer.port));
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const note = (change = {}, key = privateKey) => {
  const t = Math.floor(Date.now() / 1000), repo = "someone/site";
  const body = `${b64({ alg: "RS256", kid: "one" })}.${b64({ iss: process.env.BACKUP_TEST_ISSUER, aud: "opentithe-backup", nbf: t - 5, exp: t + 300, repository: repo, repository_id: process.env.BACKUP_TEST_REPO, repository_visibility: "private", ref: "refs/heads/main", workflow_ref: `${repo}/.github/workflows/backup.yml@refs/heads/main`, ...change })}`;
  return `Bearer ${body}.${sign("RSA-SHA256", Buffer.from(body), key).toString("base64url")}`;
};
const ask = (authorization, q = "") => fetch(`${BASE}/api/backup${q}`, { method: "POST", headers: authorization ? { authorization } : {} });
assert.equal((await ask(note())).status, 409);
await button("Set up backups"); await says("Save this backup key now");
assert.equal((await db.query("select 1 from settings where k = 'backup:key'")).rows.length, 0);
const key = await run(`document.querySelector('main [aria-label="Backup key"]').innerText.trim()`);
assert.match(key, /^otb-[\w-]{43}$/);
await button("I've saved it"); await says("The first copy comes within a day");
const kept = (await db.query("select v from settings where k = 'backup:key'")).rows[0].v;
assert.ok(!kept.includes(key.slice(4)));
await clean("/review");

// Nobody but the daily job gets a copy, and nobody gets one for a public repository.
const wrong = [null, "Bearer x.y.z", note({}, other.privateKey), note({ aud: "sts.amazonaws.com" }), note({ exp: 1 }), note({ repository_id: "1" }), note({ repository_visibility: "public" }), note({ ref: "refs/heads/other" }), note({ workflow_ref: "someone/site/.github/workflows/validate.yml@refs/heads/main" }), note({ iss: "https://token.actions.githubusercontent.com" })];
for (const [i, w] of wrong.entries()) assert.equal((await ask(w)).status, 403, `wrong note ${i}`);
const answer = await ask(note());
assert.equal(answer.status, 200);
const file = Buffer.from(await answer.arrayBuffer());
for (const w of ["casey", "example.org", "scrypt", "pass_hash"]) assert.ok(!file.includes(w), `the copy shows "${w}"`);
const { data } = unlock(file, key);
assert.deepEqual(Object.keys(data.tables), [...TABLES]);
assert.ok(data.tables.users.length > 3 && data.tables.messages.length && data.tables.published.length && data.tables.finds.length && data.tables.points.length);
assert.ok(!data.tables.settings.some((s) => s.k.startsWith("salt:")));
assert.ok(!data.tables.users.some((u) => u.username === next), "a removed account is in the copy");
assert.throws(() => unlock(file, `otb-${randomBytes(32).toString("base64url")}`), /different key/);
const broken = Buffer.from(file); broken[broken.length - 40] ^= 1;
assert.throws(() => unlock(broken, key));
assert.equal((await ask(note(), `?stored=${file.length}`)).status, 204);
await cmd("Page.navigate", { url: `${BASE}/review?tab=manage` }); await summary("Backup"); await says("Last copy:");

// A restore puts back exactly what was there, and won't write over a database in use.
await db.query("drop database if exists restored"); await db.query("create database restored");
const url = new URL(process.env.DATABASE_URL); url.pathname = "/restored";
const path = join(dir, "copy.otb"); writeFileSync(path, file);
const restore = () => spawnSync("node", ["scripts/restore.mjs", path], { encoding: "utf8", env: { ...process.env, DATABASE_URL: url.href, BACKUP_KEY: key } });
const first = restore(); assert.equal(first.status, 0, first.stderr);
const back = new pg.Client({ connectionString: url.href }); await back.connect();
const rows = async (d, t) => (await d.query(`select coalesce(json_agg(x order by x), '[]')::text as all from (select t::text as x from ${t} t ${t === "settings" ? "where k not like 'salt:%' and k <> 'backup:last'" : ""}) y`)).rows[0].all;
const counts = [];
for (const t of TABLES) { assert.equal(await rows(back, t), await rows(db, t), `"${t}" came back different`); counts.push(`${t} ${data.tables[t].length}`); }
const again = restore(); assert.equal(again.status, 1); assert.match(again.stderr, /already has something/);
await back.end();

// A real note from GitHub, when this runs there: its signature is good, and it's still refused because this isn't the backup job.
let real = "not tried here";
if (process.env.ACTIONS_ID_TOKEN_REQUEST_URL) {
  const { value } = await (await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=opentithe-backup`, { headers: { authorization: `bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` } })).json();
  delete process.env.BACKUP_TEST_ISSUER;
  const { checkJob } = await import("../lib/server/github.ts");
  await assert.rejects(checkJob(`Bearer ${value}`), /not the backup job/);
  await assert.rejects(checkJob(`Bearer ${value.slice(0, -8)}AAAAAAAA`), /bad signature/);
  real = "signature accepted, wrong job refused";
}
await db.end();
console.log(`The desk works: people can be renamed, removed and blocked. A locked copy of ${file.length} bytes was restored and is the same: ${counts.join(", ")}. GitHub's own note: ${real}. The security settings block nothing on ${every.length} pages; map pictures ${tiles ? "loaded" : "were allowed but didn't arrive here"}.`);
process.exit(0);
