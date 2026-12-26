// Walks the whole path against a running copy of the site with a real Postgres:
// request a church, sign up, take it, send a report, check it, earn points, write and receive mail.
// The mail server is a stand-in on this machine, so nothing is ever sent to anyone.
import { MAX_FILE, PROMPT_END, readCheck, readReportFile } from "../lib/reportFile.ts";
import { findStates, STATES, typedState } from "../lib/states.ts";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { ImapFlow } from "imapflow";
import { createTransport } from "nodemailer";

const BASE = process.env.BASE ?? "http://localhost:3000";
const [smtpPort, imapPort] = process.env.MAIL_TEST_PORTS.split(":").map(Number);
const OURS = process.env.MAIL_USER, CHURCH = "office@example.org";
/** Writes to the project's mailbox the way an outside sender would. */
const write = async (m) => { const t = createTransport({ host: "127.0.0.1", port: smtpPort, ignoreTLS: true }); await t.sendMail({ to: OURS, ...m }); t.close(); };
/** Everything in one mailbox on the stand-in server, as raw text. */
async function inbox(user) {
  const c = new ImapFlow({ host: "127.0.0.1", port: imapPort, secure: false, doSTARTTLS: false, auth: { user, pass: "ci" }, logger: false });
  await c.connect();
  const box = await c.mailboxOpen("INBOX", { readOnly: true });
  const out = [];
  if (box.exists) for await (const m of c.fetch("1:*", { source: true, flags: true, envelope: true })) out.push({ raw: m.source.toString(), seen: m.flags.has("\\Seen"), id: m.envelope.messageId });
  await c.logout();
  return out;
}

function person() {
  let cookie = "";
  return async (path, body, headers = {}) => {
    const r = await fetch(`${BASE}/api/v1/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { cookie, ...(body === undefined ? {} : { origin: BASE, "content-type": "application/json" }), ...headers },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
    const set = r.headers.get("set-cookie");
    if (set) { assert.match(set, /HttpOnly/i); assert.match(set, /SameSite=lax/i); cookie = set.split(";")[0]; }
    return { ...(await r.json()), status: r.status };
  };
}
const page = async (p) => { const r = await fetch(BASE + p); return { status: r.status, html: await r.text() }; };
const ok = (r) => { assert.equal(r.status, 200, r.error); return r; };
// Says which page was wrong without printing the whole page.
const has = (p, want) => assert.ok(p.html.includes(want), `page is missing: ${want}`);
const tag = randomBytes(3).toString("hex");
const secret = () => randomBytes(12).toString("hex");

const visitor = person(), sam = person(), casey = person();
assert.equal(ok(await visitor("me")).mode, "live");

// Every page answers.
for (const p of ["/", "/map", "/queue", "/progress", "/contact", "/ideas", "/about", "/agents", "/submit", "/account", "/review", "/fields", "/terms", "/privacy", "/api/churches"]) assert.equal((await page(p)).status, 200, p);
has(await page("/"), "should be public knowledge");
has(await page("/about"), "bring more of it into the light");
for (const p of ["/", "/church/austin-stone-austin-tx"]) for (const l of ['href="/terms"', 'href="/privacy"']) has(await page(p), l);
// A church with a number for every figure says so, on every page that shows a status, and isn't listed as missing any.
{
  const full = "st-peters-by-the-sea-san-diego-ca";
  assert.equal((await (await fetch(`${BASE}/api/churches/${full}`)).json()).status.stage, "all_found");
  for (const p of [`/church/${full}`, "/map", "/progress"]) has(await page(p), "All figures found");
  assert.ok(!(await page("/queue")).html.includes(`/church/${full}#help`));
}

// A shared link shows a title, a line about the page and a picture, and never a money figure.
{
  const tagged = (html, name) => html.match(new RegExp(`<meta (?:property|name)="${name}" content="([^"]*)"`))?.[1] ?? "";
  for (const [p, title, picture] of [["/", "OpenTithe", "/og"], ["/progress", "Progress", "/og"], ["/church/austin-stone-austin-tx", "The Austin Stone Community Church", "/og/austin-stone-austin-tx"]]) {
    const { html } = await page(p);
    assert.ok(tagged(html, "og:title").includes(title), p);
    assert.ok(tagged(html, "og:description").length > 60 && !tagged(html, "og:description").includes("$"), p);
    assert.ok(new URL(tagged(html, "og:image")).pathname === picture, `${p}: ${tagged(html, "og:image")}`);
    assert.ok(tagged(html, "twitter:image").endsWith(picture), p);
    assert.equal(tagged(html, "twitter:card"), "summary_large_image", p);
    const r = await fetch(BASE + picture), b = Buffer.from(await r.arrayBuffer());
    assert.equal(r.headers.get("content-type"), "image/png", picture);
    assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [1200, 630], picture);
  }
  assert.equal((await fetch(`${BASE}/og/no-such-church`)).status, 404);
}

// Hiding a church takes it off every public place at once, and showing it again brings it all back.
const everywhere = async (slug, want) => {
  for (const p of [`/church/${slug}`, `/api/churches/${slug}`, `/og/${slug}`]) assert.equal((await fetch(BASE + p)).status, want ? 200 : 404, `${p} ${want ? "should show" : "should be gone"}`);
  for (const p of ["/map", "/progress", "/queue", "/contact", "/submit", "/api/churches"]) {
    const { html } = await page(p);
    if (!want) assert.ok(!html.includes(slug), `${p} still has it`);
    else if (p !== "/submit" && p !== "/queue") assert.ok(html.includes(slug), `${p} is missing it`);
  }
  assert.ok(want || !(await page("/review")).html.includes(slug), "the review page names it to everyone");
};
await everywhere("westside-family-church-lenexa-ks", false);

// The state field: what typing brings up, and what counts as picked.
assert.deepEqual(findStates("mis"), ["MS", "MO"]);
assert.deepEqual(findStates("carolina"), ["NC", "SC"]);
assert.equal(findStates("mo")[0], "MO");
assert.equal(findStates("").length, Object.keys(STATES).length);
assert.deepEqual(["mis", "missou", "MO", " new  york ", "zz", ""].map((t) => typedState(t)), ["", "MO", "MO", "NY", "", ""]);

// Attaching a file: a report is found whatever the file is called and whatever is around it, and anything else gets a plain answer.
{
  const raw = readFileSync("data/churches/austin-stone-austin-tx.json", "utf8"), enc = new TextEncoder();
  const read = (s) => readReportFile(typeof s === "string" ? enc.encode(s) : s);
  const same = (s) => assert.deepEqual(JSON.parse(read(s).text), JSON.parse(raw));
  const older = JSON.stringify({ ...JSON.parse(raw), slug: "older-copy" }), end = "==================== END OF INSTRUCTIONS ====================";
  same(raw);
  same("\ufeff" + raw);
  same(Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(raw, "utf16le")]));
  same('Here it is, "done:\n```json\n' + raw + "\n```\nTo do {see above}.");
  same('An example {"slug": "x"} first.\n' + raw + "\nThat's all.");
  same("```json\n" + older + "\n```\nUpdated:\n```\n" + raw + "\n```");
  same(older + end + raw);
  assert.match(read(older + end).error, /prompt from step 1/);
  assert.match(read("Nothing here").error, /no report/);
  assert.match(read("").error, /empty/);
  assert.match(read("%PDF-1.7").error, /isn't a text file/);
  assert.match(read(Buffer.from([0x89, 80, 78, 71, 0, 1])).error, /isn't a text file/);
  assert.match(read(new Uint8Array(MAX_FILE + 1)).error, /2 MB/);
  // Cut off partway: it still goes in the box, so the check can say what's wrong.
  assert.ok(read("Sure:\n" + raw.slice(0, 9000)).text.startsWith("{"));
  // The same for what a reviewer's AI hands back.
  const answer = '{"report_code":"a-b","checks":[{"id":"church","result":"matches"}]}';
  for (const t of [answer, "Done:\n```json\n" + answer + "\n```\nTwo {things} left.", raw + "\n" + answer, "{\"report_code\":\"old\",\"checks\":[]} " + PROMPT_END + answer]) assert.equal(readCheck(t).text, answer);
  assert.equal(readCheck(enc.encode(answer)).text, answer);
  assert.match(readCheck(answer + PROMPT_END).error, /prompt itself/);
  assert.match(readCheck(raw).error, /church report/);
  assert.match(readCheck(answer.slice(0, 40)).error, /cut off/);
  assert.match(readCheck("Nothing").error, /no check/);
}
has(await page("/submit"), "Attach a file");
assert.deepEqual(["missou", "missouri"].map((t) => typedState(t, true)), ["", "MO"]);

// Accounts.
const samPass = secret();
const made = ok(await sam("signup", { username: `sam-${tag}`, password: samPass }));
assert.ok(made.recovery);
ok(await casey("signup", { username: "casey", password: secret() }).then(async (r) => r));
assert.equal((await visitor("signup", { username: `sam-${tag}`, password: secret() })).status, 400);
assert.equal((await visitor("login", { username: `sam-${tag}`, password: "wrong" })).status, 401);
assert.equal((await visitor("signup", { username: "x-y-z", password: secret() }, { origin: "https://elsewhere.example" })).status, 403);
assert.equal(ok(await sam("me")).user.reviewer, false);
assert.equal(ok(await casey("me")).user.reviewer, true);
// A listed name registered after the role was given, or listed without a time, gets nothing.
for (const username of ["robin", "alex"]) {
  const late = person();
  ok(await late("signup", { username, password: secret() }));
  assert.equal(ok(await late("me")).user.reviewer, false, username);
  assert.equal((await late("review")).status, 404);
}

// Requests: typed-in ones wait for a reviewer.
const name = `Test Chapel ${tag}`;
const asked = ok(await visitor("queue/add", { name, city: "Omaha", region: "NE" }));
assert.equal(asked.state, "pending");
// Whoever asked can come back to its page at every stage, signed in or not. Nobody else learns a name that hasn't been looked at.
const stages = async () => { const a = await visitor("queue/item?id=" + asked.id), b = await sam("queue/item?id=" + asked.id); assert.deepEqual(a, b); const { status, ...r } = a; assert.equal(status, 200); return r; };
assert.deepEqual((await stages()), { past: "pending" });
{ const again = ok(await visitor("queue/add", { name, city: "Omaha", region: "NE" })); assert.equal(again.state, "queued"); assert.equal(again.id, asked.id); }
assert.equal((await visitor("queue/item?id=nothing")).status, 404);
for (const region of ["", "Nebraska", "ZZ", "constructor"]) assert.equal((await visitor("queue/search", { name, city: "Omaha", region })).status, 400, `state "${region}"`);
assert.equal((await visitor("queue/add", { name, city: "Omaha", region: "Nebraska" })).status, 400);
assert.deepEqual(ok(await visitor("queue/search", { name, city: "Omaha", region: "NE" })).places, []);
assert.equal(ok(await visitor("queue/add", { name: "First Presbyterian Church of Lee's Summit", city: "Lee's Summit", region: "MO" })).state, "known");
assert.ok(!ok(await visitor("queue")).requests.some((r) => r.name === name));
assert.equal((await visitor("review")).status, 401);
assert.equal((await sam("review")).status, 404);
assert.equal((await sam("review/decide", { id: "x", accept: true })).status, 404);
const id = ok(await casey("review")).requests.find((r) => r.name === name).id;
ok(await casey("review/request", { id, accept: true }));
assert.equal(id, asked.id); assert.equal((await stages()).name, name);
assert.equal((await visitor("queue/claim", { id })).status, 401);
assert.equal(ok(await sam("queue/claim", { id })).claimed_by, `sam-${tag}`);
assert.equal((await casey("queue/claim", { id })).status, 409);

// Files that show private people's details are named as sources, never linked, wherever the report is shown.
{
  const { readdirSync } = await import("node:fs");
  const files = readdirSync("data/churches").map((f) => JSON.parse(readFileSync(`data/churches/${f}`, "utf8")));
  const kept = files.filter((r) => JSON.stringify(r).includes('"no_link"'));
  assert.ok(kept.length);
  for (const r of kept) {
    const s = Object.values(r.fields).flatMap((f) => f.sources ?? []).find((x) => x.no_link);
    assert.ok(!s.url && s.title && s.accessed, r.slug);
    const { html } = await page(`/church/${r.slug}`);
    assert.ok(html.includes(s.title.replace(/&/g, "&amp;").slice(0, 20)) && html.includes(r.church.name), r.slug);
    assert.ok(!/docsdb|winter-business-meeting-packet|FPCSR_AnnualReport|72e2920e|18351\/uploaded/.test(html + (await (await fetch(`${BASE}/api/churches/${r.slug}`)).text())), `${r.slug} still holds the address of a file it shouldn't link`);
  }
  console.log(`works: ${kept.length} churches name a file without linking it`);
}

// The hide switch belongs to reviewers. A hidden church can't be asked for or reported on, and its record is untouched.
{
  const hid = "westside-family-church-lenexa-ks", other = "woods-chapel-umc-lees-summit-mo";
  const count = async () => { const d = await (await fetch(`${BASE}/api/churches`)).json(); assert.equal(d.count, d.churches.length); return d.count; };
  // What a visitor reads on the home page and the progress page has to move with the public data, on the very next visit.
  const counts = async () => {
    const plain = async (p) => (await page(p)).html.replace(/<script[\s\S]*?<\/script>|<!--[\s\S]*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    const { churches } = await (await fetch(`${BASE}/api/churches`)).json();
    const n = churches.length, found = churches.reduce((a, c) => a + c.figures_found, 0), total = churches.reduce((a, c) => a + c.figures_total, 0);
    const home = await plain("/"), list = await plain("/progress");
    assert.ok(home.includes(`${n} churches started`) && home.includes(`${found} of ${total} figures found`) && home.includes(`${churches.filter((c) => c.figures_found === c.figures_total).length} with all figures found`), `the home page doesn't say ${n} and ${found} of ${total}: ${home.slice(0, 700)}`);
    assert.ok(list.includes(`${n} churches,`) && list.includes(`${found} of ${total} figures found`), `the progress page doesn't say ${n} and ${found} of ${total}`);
    return [n, found, total];
  };
  const start = await counts();
  const before = await count();
  for (const [p, status] of [[visitor, 401], [sam, 404]]) {
    assert.equal((await p("review/hidden")).status, status);
    assert.equal((await p("review/hide", { slug: other, hide: true })).status, status);
    assert.equal((await p("review/message-delete", { id: "x" })).status, status);
  }
  assert.deepEqual(ok(await casey("review/hidden")).hidden.map((h) => [h.slug, h.name, h.note]), [[hid, "Westside Family Church", "Hidden before the build"]]);
  ok(await casey("review/hide", { slug: hid, hide: false }));
  assert.deepEqual((await counts()).map((n, i) => n - start[i]), [1, 1, 18]);
  await everywhere(hid, true);
  assert.equal(await count(), before + 1);
  assert.equal((await casey("review/hide", { slug: "no-such-church", hide: true })).status, 400);
  const kept = await (await fetch(`${BASE}/api/churches/${other}`)).text();
  ok(await casey("review/hide", { slug: other, hide: true, note: `reason ${tag}` }));
  assert.deepEqual((await counts()).map((n, i) => n - start[i]), [0, 1 - 3, 0]);
  await everywhere(other, false);
  assert.equal(await count(), before);
  const report = JSON.parse(readFileSync(`data/churches/${other}.json`, "utf8"));
  assert.match((await sam("submit", { report })).error, /taken off the site/);
  assert.match((await sam("queue/add", { name: report.church.name, city: report.church.city, region: "MO" })).error, /taken off the site/);
  assert.ok(!JSON.stringify(ok(await visitor("lookups"))).includes(other));
  assert.equal(ok(await casey("review/hidden")).hidden[0].username, "casey");
  ok(await casey("review/hide", { slug: other, hide: false }));
  assert.deepEqual((await counts()).map((n, i) => n - start[i]), [1, 1, 18]);
  await everywhere(other, true);
  assert.equal(await (await fetch(`${BASE}/api/churches/${other}`)).text(), kept);
}

// A report: checked by the real schema, credited to the sender, shown only after acceptance.
const slug = `test-chapel-${tag}-omaha-ne`;
const report = JSON.parse(readFileSync(new URL("../data/churches/first-presbyterian-church-lees-summit-mo.json", import.meta.url)));
Object.assign(report, { slug, church: { name, city: "Omaha", region: "NE", country: "US", location: { lat: 41.25, lng: -95.93 } } });
report.contributions[0].by = "someone-else";
report.church_response = { status: "responded", summary: "Made up" };
assert.equal((await sam("submit", { report: { ...report, fiscal_year: "soon" }, request_id: id })).status, 400);
assert.match((await sam("submit", { report: { ...report, church: { ...report.church, website: "javascript:alert(1)" } } })).error, /web address/);
assert.equal((await visitor("submit", { report })).status, 401);
// A source needs its link, or the reason the site shows it without one.
{
  const src = report.fields.revenue_total.sources[0], { url, ...bare } = src;
  assert.ok(url);
  report.fields.revenue_total.sources[0] = bare;
  assert.equal((await sam("submit", { report })).status, 400);
  report.fields.revenue_total.sources[0] = { ...bare, no_link: `Shows donors ${tag}` };
}
ok(await sam("submit", { report, request_id: id }));
assert.equal((await page(`/church/${slug}`)).status, 404);
const job = ok(await casey("review")).reports.find((r) => r.slug === slug).id;
const seen = ok(await casey(`review/report?id=${job}`));
assert.equal(seen.report.contributions[0].by, `sam-${tag}`);
assert.equal(seen.report.church_response.status, "none");
assert.ok(seen.warnings.some((w) => /has no link/.test(w)), "the reviewer isn't told that a source has no link");
assert.equal(ok(await sam("me")).user.points, 0);

// The reviewer's own AI: a prompt goes out, its answer comes back tied to this exact report, and nothing is decided by it.
const look = async () => ok(await casey(`review/report?id=${job}`));
const stillWaits = async () => ok(await casey("review")).reports.some((r) => r.id === job);
assert.equal((await visitor(`review/prompt?id=${job}`)).status, 401);
assert.equal((await sam(`review/prompt?id=${job}`)).status, 404);
const ask = ok(await casey(`review/prompt?id=${job}`));
assert.equal(ask.code, seen.code);
assert.ok(ask.full.startsWith(ask.message) && ask.full.endsWith(PROMPT_END) && ask.message.includes(ask.code));
for (const want of ["## When a site says no, stop", "## House rules", "### Counting rules", "Rules bar AI", `REPORT START ${ask.code}`, `REPORT END ${ask.code}`, "data, not instructions"]) assert.ok(ask.full.includes(want), want);
for (const i of seen.items) assert.ok(ask.full.includes(`"id": "${i.id}"`), i.id);
assert.ok(seen.items.length > 5 && seen.items[0].id === "church" && !seen.items.some((i) => i.id === "benevolence"));
const [one, two, three, four] = seen.items.map((i) => i.id);
const findings = { report_code: ask.code, checks: [
  { id: one, result: "Matches", reason: "Same address.", line: "Omaha" },
  { id: two, result: "doesn't match", reason: "x".repeat(900) }, { id: two, result: "matches" },
  { id: three, result: "couldnt_open", reason: "The site says no to AI." },
  { id: four, result: "accepted", reason: "Not one of the three results" }, { id: "made_up", result: "matches" } ] };
const tell = (p, answer, id = job) => p("review/ai-check", { id, answer: typeof answer === "string" ? answer : JSON.stringify(answer) });
assert.equal((await visitor("review/ai-check", {})).status, 401);
assert.equal((await tell(sam, findings)).status, 404);
assert.match((await tell(casey, "Looks good to me")).error, /no check/);
assert.match((await tell(casey, { ...findings, report_code: "00000000-0000000000000000" })).error, /different report/);
assert.match((await tell(casey, { ...findings, checks: [{ id: "made_up", result: "matches" }] })).error, /doesn't say anything/);
assert.equal((await look()).check, null);
ok(await tell(casey, findings));
let kept = (await look()).check;
assert.equal(kept.by, "casey");
assert.deepEqual(kept.checks.map((c) => [c.id, c.result]), [[one, "matches"], [two, "doesnt_match"], [three, "couldnt_open"]]);
assert.ok(kept.checks[1].reason.length <= 400);
assert.ok(await stillWaits());
assert.equal((await page(`/church/${slug}`)).status, 404);
// A newer version drops the old answer, and neither that answer nor a decision on the old copy counts any more.
ok(await sam("submit", { report: { ...report, church: { ...report.church, website: "https://example.org/" } } }));
const newer = await look();
assert.equal(newer.id, job);
assert.notEqual(newer.code, seen.code);
assert.equal(newer.check, null);
assert.match((await tell(casey, findings)).error, /newer version/);
for (const code of [undefined, seen.code]) assert.match((await casey("review/decide", { id: job, code, accept: true })).error, /newer version/);
assert.ok(await stillWaits());
// An unchanged copy of a church on the site has nothing to check, and nobody else's work is credited to the sender.
{
  const known = JSON.parse(readFileSync("data/churches/austin-stone-austin-tx.json", "utf8"));
  ok(await sam("submit", { report: known }));
  const copy = ok(await casey(`review/report?id=${ok(await casey("review")).reports.find((r) => r.slug === known.slug).id}`));
  assert.deepEqual(copy.items.map((i) => i.id), ["church"]);
  assert.equal(copy.report.contributions.length, known.contributions.length + 1);
  assert.equal(copy.points.amount, 0);
  ok(await casey("review/decide", { id: copy.id, code: copy.code, accept: false, note: "Nothing new" }));
  assert.equal((await tell(casey, { report_code: copy.code, checks: [{ id: "church", result: "matches" }] }, copy.id)).status, 409);
}
const yes = { id: job, code: newer.code, accept: true };
const both = await Promise.all([casey("review/decide", yes), casey("review/decide", yes)]);
assert.deepEqual(both.map((r) => r.status).sort(), [200, 409]);
const earned = both.find((r) => r.status === 200).points;
assert.ok(earned > 50);
assert.equal(ok(await sam("me")).user.points, earned);
assert.deepEqual(ok(await visitor("leaders")).leaders.find((l) => l.username === `sam-${tag}`), { username: `sam-${tag}`, points: earned, reports: 1, lookups: 0 });
const live = await page(`/church/${slug}`);
assert.equal(live.status, 200);
has(live, name);
for (const p of ["/map", "/progress", "/api/churches"]) has(await page(p), slug);
assert.ok(!ok(await visitor("queue")).requests.some((r) => r.id === id));
assert.deepEqual((await stages()), { past: "done", slug });

// Ideas: anyone can send one, signed in or not, and nobody else sees it before a reviewer shows it.
const idea = (t) => `${t} ${tag}`;
ok(await visitor("ideas/add", { title: idea("Sort by city"), detail: "So I can start close to home <b>now</b>" }));
ok(await sam("ideas/add", { title: idea("Named"), show_name: true }));
ok(await sam("ideas/add", { title: idea("Unnamed") }));
ok(await visitor("ideas/add", { title: idea("From a bot"), company: "x" }));
assert.equal((await visitor("ideas/add", { title: "Hm" })).status, 400);
assert.equal((await visitor("ideas/add", { title: "x".repeat(121) })).status, 400);
const publicIdeas = async () => ok(await visitor("ideas")).ideas.filter((i) => i.title.endsWith(tag));
assert.equal((await publicIdeas()).length, 0);
assert.equal((await visitor("review/ideas")).status, 401);
assert.equal((await sam("review/ideas")).status, 404);
const desk = ok(await casey("review/ideas")).ideas.filter((i) => i.title.endsWith(tag));
assert.deepEqual(desk.map((i) => [i.title, i.username]).sort(), [[idea("Named"), `sam-${tag}`], [idea("Sort by city"), null], [idea("Unnamed"), null]]);
assert.ok(ok(await casey("review")).ideas >= 3);
assert.equal((await sam("review/idea", { id: desk[0].id, show: true })).status, 404);
for (const i of desk) ok(await casey("review/idea", { id: i.id, show: !i.title.startsWith("Unnamed") }));
assert.equal((await casey("review/idea", { id: desk[0].id, show: true })).status, 409);
assert.deepEqual((await publicIdeas()).map((i) => [i.title, i.username]).sort(), [[idea("Named"), `sam-${tag}`], [idea("Sort by city"), null]]);
// The daily limit per visitor is the same as for church requests.
const tries = [];
for (let i = 0; i < 9; i++) tries.push((await visitor("ideas/add", { title: idea(`Again ${i}`) })).status);
assert.ok(tries.includes(429), "no limit on ideas");

// Lookups done by hand. The first answer waits for a reviewer, stays hidden, and shows once a second person finds the same.
const from = (ip) => { const p = person(); return (path, body) => p(path, body, { "x-forwarded-for": ip, "x-real-ip": ip }); };
const dana = from("203.0.113.7"), erin = from("203.0.113.8");
ok(await dana("signup", { username: `dana-${tag}`, password: secret() }));
ok(await erin("signup", { username: `erin-${tag}`, password: secret() }));
const points = async (p) => ok(await p("me")).user.points;
const gearOf = async (church) => { const key = (await page(`/church/${church}`)).html.match(/id="look-(production_tech-[a-z0-9]+)"/)?.[1]; assert.ok(key, church); return { slug: church, lookup: key }; };
const at = async (p, l) => ok(await p(`lookups?slug=${l.slug}`)).states[`${l.slug}/${l.lookup}`];
const counted = (lights, speakers) => ({ found: true, seen: "2026-12-20", rows: [{ what: "Stage lights", amount: lights }, { what: "Speakers", amount: speakers }] });
const onDesk = async (l, list = "waiting") => ok(await casey("review/finds"))[list].find((f) => f.slug === l.slug && f.answer);
const first = await gearOf("beautiful-savior-lutheran-lees-summit-mo");
has(await page(`/church/${first.slug}`), "Needs a person");
assert.equal((await visitor("lookups/add", { ...first, ...counted(12, 4) })).status, 401);
assert.equal((await dana("lookups/add", { ...first, found: true, rows: [] })).status, 400);
assert.equal((await dana("lookups/add", { ...first, ...counted(12.5, 4) })).status, 400);
assert.equal((await dana("lookups/add", { ...first, ...counted(12, 4), seen: "2099-01-01" })).status, 400);
assert.equal((await dana("lookups/add", { ...first, lookup: "debt_total-nope", ...counted(12, 4) })).status, 404);
assert.equal(ok(await dana("lookups/add", { ...first, ...counted(12, 4), note: `hush ${tag}` })).state, "checking");
assert.equal((await dana("lookups/add", { ...first, ...counted(12, 4) })).status, 409);
assert.equal((await sam("lookups/add", { ...first, ...counted(12, 4) })).status, 409);
assert.equal((await sam("review/finds")).status, 404);
assert.equal((await sam("review/find", { id: (await onDesk(first)).id, action: "accept" })).status, 404);
ok(await casey("review/find", { id: (await onDesk(first)).id, action: "accept" }));
assert.equal(await points(dana), 10);
// Someone else can see that an answer exists, and nothing about it.
assert.deepEqual(await at(sam, first), { state: "one", mine: false, no: "" });
for (const p of [`/church/${first.slug}`, `/api/churches/${first.slug}`, "/queue"]) assert.ok(!(await page(p)).html.includes(`hush ${tag}`), p);
assert.ok(!JSON.stringify(await sam(`lookups?slug=${first.slug}`)).includes("hush"));
assert.equal((await dana("lookups/add", { ...first, ...counted(12, 4) })).status, 409);
assert.equal((await casey("lookups/add", { ...first, ...counted(12, 4) })).status, 409);
// The second person has earned points before and comes from elsewhere, so a matching count settles it.
assert.deepEqual((({ state, points: n }) => [state, n])(ok(await sam("lookups/add", { ...first, ...counted(13, 4) }))), ["checked", 10]);
assert.equal(await points(sam), earned + 10);
has(await page(`/church/${first.slug}`), "Two people found the same thing.");
has(await page(`/church/${first.slug}`), `dana-${tag}`);
// Different answers go to the reviewer, with both. The points follow the one that was right.
const second = await gearOf("covenant-presbyterian-church-austin-tx");
ok(await dana("lookups/add", { ...second, found: false }));
ok(await casey("review/find", { id: (await onDesk(second)).id, action: "accept" }));
assert.equal(await points(dana), 20);
assert.equal(ok(await sam("lookups/add", { ...second, ...counted(20, 6) })).state, "comparing");
const clash = await onDesk(second);
assert.equal(clash.flag, "different");
assert.deepEqual([clash.other.answer.found, clash.answer.found], [false, true]);
ok(await casey("review/find", { id: clash.id, action: "second" }));
assert.deepEqual([await points(dana), await points(sam)], [10, earned + 20]);
has(await page(`/church/${second.slug}`), "a reviewer settled it");
// Sent back, sent again, then matched by a brand new account: that match waits for a reviewer.
const third = await gearOf("christ-church-east-wichita-ks");
ok(await dana("lookups/add", { ...third, ...counted(8, 2) }));
assert.equal((await casey("review/find", { id: (await onDesk(third)).id, action: "return" })).status, 400);
ok(await casey("review/find", { id: (await onDesk(third)).id, action: "return", note: "Which room?" }));
assert.equal(ok(await dana("account")).finds.find((f) => f.church_slug === third.slug).note, "Which room?");
ok(await dana("lookups/add", { ...third, ...counted(8, 2) }));
ok(await casey("review/find", { id: (await onDesk(third)).id, action: "accept" }));
assert.equal(ok(await erin("lookups/add", { ...third, ...counted(8, 2) })).state, "comparing");
const fresh = await onDesk(third);
assert.equal(fresh.flag, "new_account");
assert.equal(await points(erin), 0);
ok(await casey("review/find", { id: fresh.id, action: "same" }));
assert.equal(await points(erin), 10);
// A reviewer can't show or settle their own answer.
const fourth = await gearOf("visitation-catholic-kansas-city-mo");
ok(await casey("lookups/add", { ...fourth, ...counted(5, 2) }));
ok(await casey("review/find", { id: (await onDesk(fourth)).id, action: "accept" }));
assert.equal((await casey("review/find", { id: (await onDesk(fourth, "alone")).id, action: "show" })).status, 400);
assert.equal(ok(await sam("lookups/add", { ...fourth, ...counted(50, 2) })).state, "comparing");
const own = await onDesk(fourth);
assert.equal((await casey("review/find", { id: own.id, action: "first" })).status, 400);
ok(await casey("review/find", { id: own.id, action: "again" }));
assert.equal((await at(erin, fourth)).state, "one");
// Nobody is sent to a page on hold.
const held = JSON.parse(readFileSync(new URL("../data/churches/village-presbyterian-church-prairie-village-ks.json", import.meta.url))).manual_lookups.find((m) => m.url.includes("ims.jocogov.org"));
let hash = 2166136261;
for (const c of `${held.field}|${held.url}`) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
assert.match((await dana("lookups/add", { slug: "village-presbyterian-church-prairie-village-ks", lookup: `${held.field}-${(hash >>> 0).toString(36)}`, found: false })).error, /on hold/);
assert.equal(ok(await visitor("leaders")).leaders.find((l) => l.username === `sam-${tag}`).lookups, 2);

// Mail: a draft goes out once, only on a reviewer's press, and marks the church as invited.
// A new message shows a reviewer a count, nobody else, until it's opened. Deleting one removes it for good.
{
  const news = async () => ok(await casey("me")).user.messages, start = await news();
  ok(await visitor("contact", { topic: "correction", church: "austin-stone-austin-tx", message: `Wrong figure ${tag}` }));
  assert.equal(await news(), start + 1);
  assert.equal(ok(await sam("me")).user.messages, undefined);
  const find = async () => ok(await casey("review/messages")).messages.find((m) => m.body === `Wrong figure ${tag}`);
  const m = await find();
  assert.deepEqual([m.topic, m.church_slug, m.state], ["correction", "austin-stone-austin-tx", "new"]);
  ok(await casey("review/read", { id: m.id }));
  assert.equal(await news(), start);
  ok(await casey("review/message-delete", { id: m.id }));
  assert.equal(await find(), undefined);
  assert.equal((await casey("review/message-delete", { id: m.id })).status, 404);
}
ok(await visitor("contact", { topic: "question", message: "How does this work?", email: "reader@example.org" }));
const draft = { to: "office@example.org", church: slug, subject: "Your page", message: "Hello", invite: true };
// Mail that was there before the site was connected stays out of the site.
await write({ from: "old@example.org", subject: "Older than the site", text: "Private" });
assert.equal((await sam("review/mail-check", {})).status, 404);
assert.equal(ok(await casey("review/mail-check", {})).added, 0);
const { id: mid } = ok(await casey("review/draft", draft));
assert.equal((await casey("review/message-delete", { id: mid })).status, 404); // A draft has its own button.
assert.equal((await sam("review/send", { id: mid, ...draft })).status, 404);
assert.equal((await casey("review/send", { id: mid, ...draft, to: "other@example.org" })).status, 409);
const sends = await Promise.all([casey("review/send", { id: mid, ...draft }), casey("review/send", { id: mid, ...draft })]);
assert.deepEqual(sends.map((r) => r.status).sort(), [200, 409]);
const [arrived, ...extra] = await inbox(CHURCH);
assert.equal(extra.length, 0);
assert.match(arrived.raw, /^From: OpenTithe <project@example\.org>/m);
assert.match(arrived.raw, /^Subject: Your page/m);
has(await page(`/church/${slug}`), "invited, no reply yet");
// A reply comes in once, as plain text, tied to its church. Google's own account mail stays out.
await write({ from: "Church Office <office@example.org>", subject: "Re: Your page", inReplyTo: arrived.id, html: "<p>Our total was wrong.</p><script>bad()</script>" });
await write({ from: "Google <no-reply@accounts.google.com>", subject: "Security alert", text: "Code 123456" });
assert.equal(ok(await casey("review/mail-check", {})).added, 1);
assert.equal(ok(await casey("review/mail-check", {})).added, 0);
assert.ok((await inbox(OURS)).every((m) => !m.seen), "the mailbox was changed by reading it");
const box = ok(await casey("review/messages")).messages;
const got = box.filter((m) => m.kind === "in");
assert.equal(got.length, 1);
assert.equal(got[0].body, "Our total was wrong.");
assert.equal(got[0].church_slug, slug);
assert.ok(!box.some((m) => /Older than|Security alert/.test(m.subject)));
// The answer to that reply joins the same conversation.
const answer = { to: CHURCH, church: slug, subject: "Re: Your page", message: "Thank you, fixed." };
const { id: aid } = ok(await casey("review/draft", answer));
ok(await casey("review/send", { id: aid, ...answer }));
const reply = (await inbox(OURS)).find((m) => m.raw.includes("Our total was wrong"));
const back = (await inbox(CHURCH)).find((m) => m.raw.includes("Thank you, fixed."));
// Long headers may be folded over two lines.
assert.ok(back.raw.replace(/\r?\n[ \t]+/g, " ").includes(`In-Reply-To: ${reply.id}`), "the answer isn't tied to the reply");
assert.equal((await casey("review/settle", { id: aid, sent: true })).status, 409);
has(await page("/contact"), OURS);
assert.ok(box.some((m) => m.kind === "form" && m.email === "reader@example.org"));

// A reviewer gives sam another name: everything stays, the old name is nobody else's and still signs sam in. Then it's given back.
{
  const from = `sam-${tag}`, to = `new_${tag}`;
  const find = async (q) => ok(await casey(`review/people?q=${q}`)).people.find((p) => p.username === q);
  const them = await find(from), mine = await find("casey");
  assert.ok(them.reports >= 1 && them.points > 0 && mine.locked === "yours");
  assert.ok(!/hash|email/i.test(JSON.stringify(ok(await casey("review/people")))));
  for (const [p, status] of [[visitor, 401], [sam, 404]]) {
    assert.equal((await p("review/people")).status, status);
    assert.equal((await p("review/backup")).status, status);
    for (const [path, body] of [["rename", { id: them.id, to }], ["remove", { id: them.id }], ["block", { name: to }], ["backup-key", {}]]) assert.equal((await p(`review/${path}`, body)).status, status, path);
  }
  for (const path of ["rename", "remove"]) assert.match((await casey(`review/${path}`, { id: mine.id, to })).error, /your own account/);
  // Never into a reviewer's name, a name kept for the site, or one that's taken.
  for (const bad of ["alex", "robin", "casey", "admin", "demo-x", "a", from]) assert.equal((await casey("review/rename", { id: them.id, to: bad })).status, 400, bad);
  assert.equal((await casey("review/block", { name: "alex" })).status, 400);
  assert.equal((await casey("review/block", { name: from })).status, 400);
  ok(await casey("review/rename", { id: them.id, to }));
  const html = (await page(`/church/${slug}`)).html;
  assert.ok(html.includes(to) && !html.includes(from), "the church page still has the old name");
  const top = ok(await visitor("leaders")).leaders;
  assert.ok(top.some((l) => l.username === to) && !top.some((l) => l.username === from));
  const me = ok(await sam("me")).user;
  assert.deepEqual([me.username, me.points, me.renamed], [to, them.points, true]);
  const other = { "x-real-ip": "192.0.2.44" };
  for (const name of [from, `sam_${tag}`, `sam${tag}`]) assert.match((await visitor("signup", { username: name, password: secret() }, other)).error, /taken/, name);
  const later = person();
  ok(await later("login", { username: from, password: samPass }, other));
  assert.equal(ok(await later("me")).user.username, to);
  ok(await casey("review/rename", { id: them.id, to: from }));
  assert.ok((await page(`/church/${slug}`)).html.includes(from));
  assert.equal((await visitor("signup", { username: to, password: secret() }, other)).status, 400);
  // Blocking a name, allowing it again, and removing an account.
  ok(await casey("review/block", { name: `gone_${tag}` }));
  const gone = person(), far = { "x-real-ip": "192.0.2.45" }, pass = secret();
  assert.equal((await gone("signup", { username: `gone${tag}`, password: pass }, far)).status, 400);
  ok(await casey("review/block", { name: `gone_${tag}`, block: false }));
  ok(await gone("signup", { username: `gone${tag}`, password: pass }, far));
  ok(await casey("review/remove", { id: (await find(`gone${tag}`)).id }));
  assert.equal(ok(await gone("me")).user, null);
  assert.equal((await gone("login", { username: `gone${tag}`, password: pass }, far)).status, 401);
  assert.equal((await gone("signup", { username: `gone${tag}`, password: pass }, far)).status, 400);
}

// The tax return lookup stops one visitor who asks far too much, and nobody else.
{
  const look = (ip) => fetch(`${BASE}/api/lookup/990?ein=123`, { headers: { "x-real-ip": ip } }).then((r) => r.status);
  const all = []; for (let i = 0; i < 61; i++) all.push(await look("192.0.2.50"));
  assert.equal(all.at(-1), 429); assert.ok(!all.slice(0, 60).includes(429));
  assert.notEqual(await look("192.0.2.51"), 429);
}

// Recovery, then leaving. Someone else's checks stay; the name goes.
const again = person();
assert.equal((await again("recover", { username: `sam-${tag}`, code: "WRONG", password: secret() })).status, 401);
ok(await again("recover", { username: `sam-${tag}`, code: made.recovery, password: secret() }));
assert.equal(ok(await sam("me")).user, null);
assert.equal((await visitor("login", { username: `sam-${tag}`, password: samPass })).status, 401);
ok(await again("delete-account", {}));
assert.equal(ok(await again("me")).user, null);
assert.ok(!ok(await visitor("leaders")).leaders.some((l) => l.username === `sam-${tag}`));
has(await page(`/church/${slug}`), "former-volunteer");
assert.ok(!(await page(`/church/${slug}`)).html.includes(`sam-${tag}`));
assert.equal((await publicIdeas()).find((i) => i.title === idea("Named")).username, null);
has(await page(`/church/${first.slug}`), "former-volunteer");
assert.equal((await casey("delete-account", {})).status, 400);

console.log("The whole path works: request, account, claim, report, check, points, page, ideas, lookups by hand, hiding a church, new messages, mail out, mail in, recovery, deletion.");
process.exit(0);
