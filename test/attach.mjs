// Attaches files in a real Chrome, the one already on the test machine, driven directly so nothing extra is installed.
// Covers the submit page, a claimed church's page and the review desk. Run it against a running copy of the site.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";

const BASE = process.env.BASE ?? "http://localhost:3000";
const dir = mkdtempSync(join(tmpdir(), "attach-"));
const chrome = spawn(process.env.CHROME ?? "google-chrome", ["--headless=new", "--no-sandbox", "--remote-debugging-port=9333", `--user-data-dir=${join(dir, "profile")}`, "--window-size=390,844", "about:blank"], { stdio: "ignore" });
process.on("exit", () => chrome.kill());
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Tries until it works, for up to 15 seconds, then fails with the last reason. */
async function until(what, f) {
  let last = "";
  for (let i = 0; i < 75; i++) { try { const v = await f(); if (v) return v; } catch (e) { last = e.message; } await wait(200); }
  assert.fail(`Never happened: ${what}. ${last}`);
}

const tab = await until("Chrome started", async () => (await (await fetch("http://127.0.0.1:9333/json")).json()).find((t) => t.type === "page"));
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
let n = 0; const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); waiting.delete(d.id); };
const cmd = (method, params = {}) => new Promise((ok, no) => { waiting.set(++n, (d) => (d.error ? no(new Error(`${method}: ${d.error.message}`)) : ok(d.result))); ws.send(JSON.stringify({ id: n, method, params })); });
const run = async (expression) => { const r = await cmd("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
const box = () => run(`document.querySelector("textarea").value`);
const text = () => run(`document.querySelector("main").innerText`);
const button = (label) => run(`(() => { const b = [...document.querySelectorAll("main button")].find((b) => b.innerText.trim() === ${JSON.stringify(label)}); b?.click(); return !!b; })()`);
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
await db.end();

console.log("Sharing works. Attaching works on the submit page, a claimed church's page and the review desk.");
process.exit(0);
