// Attaches files in a real Chrome.
// Covers the submit page, a claimed church's page and the review desk. Run it against a running copy of the site.
import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { openChrome, until } from "./chrome.mjs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const { dir, cmd, run } = await openChrome(9333);
const box = () => run(`document.querySelector("textarea").value`);
const text = () => run(`document.querySelector("main").innerText`);
const button = (label) => run(`(() => { const b = [...document.querySelectorAll("main button")].find((b) => b.innerText.trim() === ${JSON.stringify(label)} && !b.disabled); b?.click(); return !!b; })()`);
const open = async (path) => {
  await cmd("Page.navigate", { url: BASE + path });
  await until(`${path} is ready`, () => run(`location.pathname === ${JSON.stringify(path.split("?")[0])} && !!document.querySelector("textarea") && Object.keys(document.querySelector("textarea")).some((k) => k.startsWith("__react"))`));
};
/** Puts a file in the picker, as choosing it by hand would. */
async function attach(name, content) {
  const path = join(dir, name);
  writeFileSync(path, content);
  const { root } = await cmd("DOM.getDocument");
  const { nodeId } = await cmd("DOM.querySelector", { nodeId: root.nodeId, selector: "main input[type=file]" });
  await cmd("DOM.setFileInputFiles", { nodeId, files: [path] });
}

// Sharing: the share sheet gets this page's own link and nothing after it, closing the sheet says nothing,
// a browser without one copies the link, and a private page shares the home page.
{
  const show = async (path) => { await cmd("Page.navigate", { url: BASE + path }); await until(`${path} is ready`, () => run(`location.pathname === ${JSON.stringify(path.split("?")[0])} && Object.keys(document.querySelector(".share") ?? {}).some((k) => k.startsWith("__react"))`)); };
  const press = () => run(`document.querySelector(".share").click()`);
  const church = "/church/austin-stone-austin-tx";
  await show(church + "?x=1");
  await run(`window.got = []; navigator.share = async (d) => { window.got.push(d); throw new DOMException("closed", "AbortError"); }`);
  await press(); await run(`[...document.querySelectorAll("main button")].find((b) => b.innerText.trim() === "Share").click()`);
  await until("both buttons share", () => run(`window.got.length === 2`));
  const got = await run(`window.got`);
  for (const d of got) { assert.equal(d.url, BASE + church); assert.ok(d.title.startsWith("The Austin Stone Community Church")); }
  assert.equal(await run(`document.querySelectorAll(".toast").length`), 0);
  await run(`navigator.share = undefined; Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.copied = t; } }, configurable: true })`);
  await press(); await until("it says so", () => run(`document.querySelector(".toast")?.innerText === "Link copied"`));
  assert.equal(await run(`window.copied`), BASE + church);
  await show("/account");
  await run(`navigator.share = async (d) => { window.got = d; }`); await press();
  await until("the home page is shared", () => run(`window.got?.url === ${JSON.stringify(BASE + "/")}`));
}

const raw = readFileSync("data/churches/austin-stone-austin-tx.json", "utf8"), report = JSON.parse(raw);
const filled = (name) => until(`${name} is in the box`, async () => { assert.deepEqual(JSON.parse(await box()), report); const t = await text(); return t.includes(name) && t.includes("Remove") && /Ready to send/.test(t); });
const refused = async (why) => { await until(`the message "${why}"`, async () => (await text()).includes(why)); assert.equal(await box(), "", why); };
const removed = async () => { assert.ok(await button("Remove")); await until("the box is empty again", async () => (await box()) === "" && !(await text()).includes("Remove")); };

async function everyCase() {
  await attach("report.json", raw); await filled("report.json"); await removed();
  await attach("report.json", raw); await filled("report.json"); await removed(); // the same file again
  await attach("report.txt", raw); await filled("report.txt"); await removed();
  await attach("answer.md", "Here's the report.\n\n```json\n" + raw + "\n```\n\nTo do: nothing.\n"); await filled("answer.md"); await removed();
  await attach("words.txt", "I finished {mostly}. " + raw + "\nThat's everything."); await filled("words.txt"); await removed();
  await attach("notes.txt", "Only some notes."); await refused("no report in that file");
  await attach("big.json", "x".repeat(2_000_001)); await refused("over 2 MB");
  await attach("photo.json", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])); await refused("isn't a text file");
  await attach("scan.txt", "%PDF-1.7\n"); await refused("isn't a text file");
  // A bad file leaves a good one alone.
  await attach("report.json", raw); await filled("report.json");
  await attach("notes.txt", "Only some notes.");
  await until("the message shows", async () => (await text()).includes("no report in that file"));
  assert.deepEqual(JSON.parse(await box()), report);
}

// Its own address, so sign-ups made by the other test don't count against this one.
await cmd("Network.enable"); await cmd("Network.setExtraHTTPHeaders", { headers: { "x-real-ip": "192.0.2.7" } });
await cmd("Page.enable"); await cmd("Runtime.enable"); await cmd("DOM.enable");
await open("/submit");
await everyCase();

// The claimed church's page, signed in as the person who took it.
const post = (path, body) => run(`fetch("/api/v1/${path}", { method: "POST", headers: { "content-type": "application/json" }, body: ${JSON.stringify(JSON.stringify(body))} }).then(async (r) => ({ ok: r.ok, ...(await r.json()) }))`);
const tag = randomBytes(3).toString("hex");
const made = await post("signup", { username: `pat-${tag}`, password: randomBytes(12).toString("hex") });
assert.ok(made.ok, made.error);
const id = `attach-${tag}`, db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query("insert into requests (id, name, city, region) values ($1, $2, 'Omaha', 'NE')", [id, `Attach Test Church ${tag}`]);
await db.query("insert into requests (id, name, city, region, created_at) values ($1, 'Aardvark Chapel', 'Tulsa', 'OK', now() - interval '3 days'), ($2, 'Zion Test Church', 'Mobile', 'AL', now() - interval '2 days')", [`old-${tag}`, `mid-${tag}`]);

// At iPhone size: the home page finds a church however its name is typed, and offers the form when it isn't there.
{
  const go = async (path) => { await cmd("Page.navigate", { url: BASE + path }); await until(`${path} is ready`, () => run(`location.pathname === ${JSON.stringify(path)} && Object.keys(document.querySelector("main input, .side input") ?? document.querySelector("main button") ?? {}).some((k) => k.startsWith("__react"))`)); };
  const fits = async (what) => assert.ok(await run(`document.documentElement.scrollWidth <= innerWidth`), `${what} is wider than the screen`);
  const type = (v) => run(`(() => { const t = document.querySelector("#find-church"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(t, ${JSON.stringify(v)}); t.dispatchEvent(new Event("input", { bubbles: true })); })()`);
  const hits = () => run(`[...document.querySelectorAll(".findbox .row strong")].map((b) => b.innerText)`);
  await go("/"); await fits("home");
  for (const [v, want] of [["saint pauls lees summit", "St. Paul's Episcopal Church"], ["AUSTIN STONE", "The Austin Stone Community Church"], ["first presbyterian church of lee’s", "First Presbyterian Church of Lee's Summit"]]) {
    await type(v); await until(`"${v}" finds ${want}`, async () => { const h = await hits(); return h.length === 1 && h[0].includes(want); });
  }
  await type("Nowhere Chapel"); await until("nothing fits", async () => (await text()).includes("isn't on the site yet")); await fits("home with no match");
  assert.ok(await button("Request it"));
  await until("the form has the name", () => run(`document.querySelector(".sheet input[type=text]")?.value === "Nowhere Chapel"`));

  // Every part of the queue sorts by itself.
  await go("/queue"); await fits("queue");
  const part = (n) => run(`(() => { const h = document.querySelectorAll(".sorthead")[${n}], out = []; for (let e = h.nextElementSibling; e && !e.matches(".sorthead"); e = e.nextElementSibling) for (const r of e.matches(".row") ? [e] : e.querySelectorAll(".row")) out.push(r.innerText); return out; })()`);
  const pick = (n, v) => run(`(() => { const s = document.querySelectorAll(".sorthead select")[${n}]; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(s, ${JSON.stringify(v)}); s.dispatchEvent(new Event("change", { bubbles: true })); })()`);
  await until("three sorts", () => run(`document.querySelectorAll(".sorthead select").length === 3`));
  const mine = async () => (await part(0)).filter((r) => /Aardvark|Zion Test|Attach Test/.test(r)).map((r) => r.slice(0, 4)).join();
  for (const [v, want] of [["newest", "Atta,Zion,Aard"], ["oldest", "Aard,Zion,Atta"], ["name", "Aard,Atta,Zion"], ["state", "Zion,Atta,Aard"]]) { await pick(0, v); await until(`requests by ${v}`, async () => (await mine()) === want); }
  assert.equal(new Set((await part(1)).map((r) => r.split("\n")[0])).size, 4, "the first four lookups repeat");
  const mins = async () => (await part(1)).map((r) => Number(/(\d+) min/.exec(r)?.[1] ?? 99));
  await pick(1, "short"); await until("shortest first", async () => { const m = await mins(); return m[0] <= 3 && m.every((x, i) => !i || x >= m[i - 1]); });
  const figures = async () => (await part(2)).map((r) => Number(/(\d+) of/.exec(r)[1]));
  const few = await figures(); assert.deepEqual(few, [...few].sort((a, b) => a - b));
  await pick(2, "most"); await until("most first", async () => (await figures())[0] === few.at(-1));
  await pick(2, "name"); await until("by name", async () => { const r = (await part(2)).map((x) => x.split("\n")[0]); return r.join() === [...r].sort((a, b) => a.localeCompare(b)).join(); });

  // The map's list has one measure, fullest first.
  await go("/map"); await until("the list shows", () => run(`document.querySelectorAll(".side .row").length > 20`));
  const listed = await run(`[...document.querySelectorAll(".side .row")].map((r) => r.innerText)`);
  const got = listed.map((r) => Number(/(\d+) of \d+ figures/.exec(r)?.[1] ?? 0));
  assert.deepEqual(got, [...got].sort((a, b) => b - a)); assert.ok(!listed.join().includes("%"));
}
const took = await post("queue/claim", { id });
assert.ok(took.ok, took.error);
await open(`/queue/${id}`);
assert.match(await text(), /2\. Send what it returns/);
assert.match(await run(`document.querySelector("main").textContent`), /downloadable \.json file/);
await everyCase();

// The review desk, signed in as the reviewer the other test made.
const cookie = randomBytes(24).toString("base64url"), waits = `desk-${tag}`, church = `Desk Test Church ${tag}`;
await db.query("insert into sessions (token_hash, user_id, expires_at) select $1, id, now() + interval '1 hour' from users where username = 'casey'", [createHash("sha256").update(cookie).digest("hex")]);
await db.query("insert into submissions (id, slug, report) values ($1, $2, $3::jsonb)", [waits, `desk-test-${tag}-austin-tx`, JSON.stringify({ ...report, slug: `desk-test-${tag}-austin-tx`, church: { ...report.church, name: church } })]);
await cmd("Network.setCookie", { url: BASE, name: "ot_session", httpOnly: true, path: "/", value: cookie });
await cmd("Page.navigate", { url: `${BASE}/review` });
const says = (what) => until(`the desk says "${what}"`, async () => (await text()).includes(what));
const summary = (label) => run(`(() => { const s = [...document.querySelectorAll("main summary")].find((s) => s.innerText.includes(${JSON.stringify(label)})); s?.click(); return !!s; })()`);
const openReport = async () => { await until("the report is listed", () => run(`(() => { const b = [...document.querySelectorAll("main button.row")].find((b) => b.innerText.includes(${JSON.stringify(church)})); b?.click(); return !!b; })()`)); await says("What changes"); };
await openReport();
assert.ok(await summary("Check it with your own AI"));
await says("Copy the prompt"); await says("Download as file");
const ask = await run(`fetch("/api/v1/review/prompt?id=${waits}").then((r) => r.json())`);
assert.ok(ask.full.includes(church));
const good = { report_code: ask.code, checks: [{ id: "church", result: "matches", reason: "Right church.", line: "500 E St Johns Ave" }, { id: "revenue_total", result: "matches", reason: "Same." }, { id: "debt_total", result: "doesnt_match", reason: "The page says <b>less</b>." }, { id: "property_value", result: "couldnt_open", reason: "Human check." }] };
await attach("report.json", raw); await says("That's a church report");
await attach("check.md", ask.full); await says("That looks like the prompt itself");
await attach("photo.json", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0])); await says("isn't a text file");
await attach("other.json", JSON.stringify({ ...good, report_code: "00000000-0000000000000000" })); await says("different report");
assert.ok(!(await text()).includes("Run the AI check again"));
await attach("answer.md", "Here it is.\n\n```json\n" + JSON.stringify(good, null, 2) + "\n```\n"); await says("Run the AI check again");
await says("1 doesn't match"); await says("1 couldn't be opened"); await says("2 match");
// Problems first, then what the AI skipped, then what matched.
const order = await run(`[...document.querySelectorAll("main summary .mark")].map((m) => m.textContent)`);
assert.deepEqual(order.slice(0, 3), ["Doesn't match", "Couldn't open", "Not checked"]);
assert.deepEqual(order.slice(-2), ["Matches", "Matches"]);
assert.ok((await text()).includes("Matches · 2"));
assert.ok(await summary("Doesn't match"));
await until("its words show as plain text", async () => (await run(`document.querySelector("main .said").innerText`)).includes("<b>less</b>"));
// Pasting does the same, and a second answer replaces the first.
await summary("Run the AI check again"); await says("Copy the prompt");
await run(`(() => { const t = document.querySelector('main textarea[aria-label="Your AI\\'s answer"]'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(t, ${JSON.stringify(JSON.stringify({ ...good, checks: good.checks.slice(0, 2) }))}); t.dispatchEvent(new Event("input", { bubbles: true })); })()`);
await until("the button shows", () => button("Show the results"));
await until("the second answer shows", async () => { const t = await text(); return t.includes("2 match") && !t.includes("1 doesn't match"); });
assert.equal((await db.query("select status from submissions where id = $1", [waits])).rows[0].status, "waiting");
// The sender changes the report while the page is open: pressing the button puts nothing on the site.
await db.query("update submissions set report = jsonb_set(report, '{fiscal_year}', '2025') where id = $1", [waits]);
assert.ok(await button("Put it on the site")); await says("They sent a newer version");
assert.ok(await button("×")); await openReport();
assert.ok(!(await text()).includes("Run the AI check again"), "an answer about the older version still shows");
assert.ok(await button("Put it on the site"));
await until("it's on the site", async () => (await db.query("select status from submissions where id = $1", [waits])).rows[0].status === "accepted");

// A new message shows in the top bar, opens from there, and asks once before it's deleted.
const words = `Desk message ${tag}`;
await db.query("insert into messages (id, kind, topic, church_slug, name, subject, body) values ($1, 'form', 'correction', 'austin-stone-austin-tx', $2, 'A figure is wrong', $3)", [`msg-${tag}`, `Reader ${tag}`, words]);
await cmd("Page.navigate", { url: `${BASE}/progress` });
await until("the count shows in the top bar", () => run(`(() => { const a = document.querySelector("header .news"); a?.click(); return !!a; })()`));
await says(`Reader ${tag}`);
assert.ok(await summary(`Reader ${tag}`)); await says(words);
await until("it's marked as read", async () => (await db.query("select state from messages where id = $1", [`msg-${tag}`])).rows[0].state === "read");
assert.ok(await button("Delete")); await says("Delete this message for good?");
assert.equal((await db.query("select 1 from messages where id = $1", [`msg-${tag}`])).rows.length, 1);
for (const b of ["Keep it", "Delete", "Delete it"]) await until(`the button "${b}" shows`, () => button(b));
await until("it's gone", async () => (await db.query("select 1 from messages where id = $1", [`msg-${tag}`])).rows.length === 0 && !(await text()).includes(`Reader ${tag}`));

// Hiding a church, starting from its own page.
await cmd("Page.navigate", { url: `${BASE}/church/austin-stone-austin-tx` });
await until("the church page offers it", () => run(`(() => { const a = [...document.querySelectorAll("main a")].find((a) => a.innerText === "Hide this page"); a?.click(); return !!a; })()`));
await says("It leaves the map");
assert.equal(await run(`document.querySelector("main select").value`), "austin-stone-austin-tx");
await until("the button shows", () => button("Hide it")); await says("Hidden · 1"); await says("Show again");
// Going to the home page by its link, without a reload, shows the new count too.
const shown = () => run(`document.querySelector('main a[href="/progress"]')?.innerText.replace(/\\s+/g, " ") ?? ""`);
const homeSays = (n) => until(`the home page says ${n} churches`, async () => (await shown()).startsWith(`${n} churches started`));
const toHome = async (n) => { await run(`document.querySelector("header .brand").click()`); await homeSays(n); await run(`history.back()`); await says("Hide a church"); };
const now = (await (await fetch(`${BASE}/api/churches`)).json()).count;
await toHome(now);
assert.equal((await fetch(`${BASE}/church/austin-stone-austin-tx`)).status, 404);
await until("the button is free", () => button("Show again")); await says("Hidden · 0");
await toHome(now + 1);
// And so does Back, to a home page seen before the change.
await run(`fetch("/api/v1/review/hide", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slug: "austin-stone-austin-tx", hide: true }) }).then((r) => r.status)`);
await cmd("Page.navigate", { url: `${BASE}/` }); await homeSays(now);
await until("the account link opens", () => run(`(() => { const a = document.querySelector("header .acct"); a?.click(); return !!a; })()`));
await until("the desk link opens", () => run(`(() => { const a = document.querySelector('main a[href^="/review"]'); a?.click(); return !!a; })()`));
await until("the tab opens", () => button("Manage"));
await until("the hide section opens", () => summary("Hide a church"));
await until("the button is there", () => button("Show again")); await says("Hidden · 0");
await run(`history.go(-2)`); await homeSays(now + 1);
assert.equal((await fetch(`${BASE}/church/austin-stone-austin-tx`)).status, 200);
await db.end();

console.log("Sharing works. Attaching works on the submit page, a claimed church's page and the review desk. The message count, deleting a message and hiding a church work from the page.");
process.exit(0);
