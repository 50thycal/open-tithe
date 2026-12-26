import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import * as auth from "@/lib/server/auth";
import * as backup from "@/lib/server/backup";
import { forget } from "@/lib/server/cached";
import { getDb, MODE, Off, type Db } from "@/lib/server/db";
import * as finds from "@/lib/server/finds";
import * as hidden from "@/lib/server/hidden";
import * as ideas from "@/lib/server/ideas";
import { forVisitors } from "@/lib/server/lists";
import * as mail from "@/lib/server/messages";
import * as people from "@/lib/server/people";
import * as queue from "@/lib/server/queue";
import * as reports from "@/lib/server/reports";
import { searchPlaces } from "@/lib/server/places";
import { ipOf, limit, Say, visitorKey } from "@/lib/server/util";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Body = Record<string, unknown>;
interface Ctx { db: Db; visitor: string; user: auth.User | null; body: Body; params: URLSearchParams }
type Session = { session: string; recovery?: string };

const signedIn = (c: Ctx) => { if (!c.user) throw new Say("Sign in first.", 401); return c.user; };
const reviewer = (c: Ctx) => { const u = signedIn(c); if (!u.reviewer) throw new Say("Not found.", 404); return u; };

/** Changes that touch nothing a visitor sees. After every other one, the kept copy of the public lists is thrown away. */
const PRIVATE = new Set(["signup", "login", "recover", "logout", "preview-login", "contact", "queue/search", "review/ai-check", "review/read", "review/message-delete", "review/draft", "review/draft-delete", "review/mail-check", "review/backup-key", "review/block"]);

/** Runs now, and once more a few seconds later: a page that was already being made from the old data could otherwise be kept. */
function soonAfter(f: () => void) {
  f();
  after(async () => { await new Promise((r) => setTimeout(r, 4000)); f(); });
}

function refresh(...slugs: (string | undefined)[]) { soonAfter(() => { forget("churches"); refreshNow(); slugs.forEach(refreshNow); }); }

function refreshNow(slug?: string) {
  if (!slug) for (const p of ["/", "/map", "/progress", "/submit", "/contact", "/queue", "/api/churches"]) revalidatePath(p);
  else { revalidatePath(`/church/${slug}`); revalidatePath(`/api/churches/${slug}`); revalidatePath(`/og/${slug}`); }
}

const GET_: Record<string, (c: Ctx) => unknown> = {
  me: async (c) => ({ mode: MODE, user: c.user?.reviewer ? { ...c.user, messages: await mail.unread(c.db) } : c.user }),
  queue: async (c) => queue.showQueue(await queue.listQueue(c.db)),
  "queue/item": (c) => queue.oneRequest(c.db, c.params.get("id") ?? ""),
  leaders: async (c) => ({ leaders: await reports.leaders(c.db) }),
  ideas: (c) => ideas.listIdeas(c.db),
  lookups: async (c) => finds.states(await finds.stateRows(c.db), c.params.get("slug"), c.user),
  account: (c) => reports.mySubmissions(c.db, signedIn(c)),
  review: (c) => { reviewer(c); return reports.reviewList(c.db); },
  "review/report": (c) => { reviewer(c); return reports.reviewOne(c.db, c.params.get("id") ?? ""); },
  "review/prompt": (c) => { reviewer(c); return reports.reviewPrompt(c.db, c.params.get("id") ?? ""); },
  "review/finds": (c) => finds.reviewFinds(c.db, reviewer(c)),
  "review/ideas": (c) => { reviewer(c); return ideas.allIdeas(c.db); },
  "review/hidden": (c) => { reviewer(c); return hidden.listHidden(c.db); },
  "review/people": (c) => people.listPeople(c.db, reviewer(c), c.params.get("q") ?? ""),
  "review/backup": (c) => { reviewer(c); return backup.status(c.db); },
  "review/messages": (c) => { reviewer(c); return mail.listMessages(c.db); },
};

const POST_: Record<string, (c: Ctx) => unknown> = {
  signup: (c) => auth.signUp(c.db, c.visitor, c.body),
  login: (c) => auth.logIn(c.db, c.visitor, c.body),
  recover: (c) => auth.recover(c.db, c.visitor, c.body),
  "preview-login": (c) => auth.previewSignIn(c.db),
  "delete-account": async (c) => { refresh(...(await auth.deleteAccount(c.db, signedIn(c)))); return { session: "" }; },
  logout: async (c) => { const t = (await cookies()).get(auth.COOKIE)?.value; if (t) await auth.logOut(c.db, t); return { session: "" }; },
  "queue/search": (c) => searchPlaces(c.db, c.visitor, c.body),
  "queue/add": (c) => queue.addRequest(c.db, c.visitor, c.body),
  "queue/claim": (c) => queue.claim(c.db, signedIn(c), String(c.body.id ?? "")),
  "queue/release": (c) => queue.release(c.db, signedIn(c), String(c.body.id ?? "")),
  submit: (c) => reports.submit(c.db, signedIn(c), c.body),
  "lookups/add": async (c) => { const r = await finds.add(c.db, c.visitor, signedIn(c), c.body); if (r.slug) refresh(r.slug); return { state: r.state, points: r.points }; },
  "ideas/add": (c) => ideas.addIdea(c.db, c.visitor, c.user, c.body),
  contact: (c) => mail.contact(c.db, c.visitor, c.body),
  "review/decide": async (c) => { reviewer(c); const r = await reports.decide(c.db, c.body); if (r.accepted) refresh(r.slug); return r; },
  "review/ai-check": (c) => reports.saveCheck(c.db, reviewer(c), c.body),
  "review/request": (c) => { reviewer(c); return reports.decideRequest(c.db, c.body); },
  "review/find": async (c) => { const r = await finds.decide(c.db, reviewer(c), c.body); if (r.slug) refresh(r.slug); return { ok: true }; },
  "review/idea": (c) => { reviewer(c); return ideas.decideIdea(c.db, c.body); },
  "review/read": (c) => { reviewer(c); return mail.markRead(c.db, c.body); },
  "review/message-delete": (c) => { reviewer(c); return mail.deleteMessage(c.db, c.body); },
  "review/hide": async (c) => { const r = await hidden.setHidden(c.db, reviewer(c), c.body); refresh(r.slug); return { ok: true }; },
  "review/rename": async (c) => { refresh(...(await people.rename(c.db, reviewer(c), c.body))); return { ok: true }; },
  "review/remove": async (c) => { refresh(...(await people.remove(c.db, reviewer(c), c.body))); return { ok: true }; },
  "review/block": (c) => { reviewer(c); return people.block(c.db, c.body); },
  "review/backup-key": (c) => { reviewer(c); return backup.setKey(c.db, c.body); },
  "review/draft": (c) => { reviewer(c); return mail.saveDraft(c.db, c.body); },
  "review/draft-delete": (c) => { reviewer(c); return mail.deleteDraft(c.db, c.body); },
  "review/mail-check": (c) => { reviewer(c); return mail.checkMail(c.db); },
  "review/settle": async (c) => { reviewer(c); const r = await mail.settle(c.db, c.body); if ("slug" in r) refresh(r.slug); return r; },
  "review/send": async (c) => { reviewer(c); const r = await mail.sendDraft(c.db, c.body); if ("slug" in r) refresh(r.slug); return r; },
};

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

function fail(e: unknown): Response {
  if (e instanceof Say) return json({ error: e.message }, e.status);
  if (e instanceof Off) return json({ error: "Accounts and requests aren't switched on yet.", mode: "off" }, 503);
  console.error("api error", (e as Error)?.stack ?? e);
  return json({ error: "Something went wrong on the site. Try again in a minute." }, 500);
}

async function context(req: Request, body: Body): Promise<Ctx> {
  const db = await getDb();
  // Only a change is counted against the person making it.
  const [visitor, user] = await Promise.all([req.method === "POST" ? visitorKey(db, ipOf(req)) : "", auth.userFrom(db, (await cookies()).get(auth.COOKIE)?.value)]);
  return { db, visitor, user, body, params: new URL(req.url).searchParams };
}

async function setSession(session: string) {
  (await cookies()).set(auth.COOKIE, session, {
    httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: session ? auth.SESSION_DAYS * 86400 : 0,
  });
}

export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    const name = (await params).path.join("/");
    if (name === "me" && MODE === "off") return json({ mode: MODE, user: null });
    // With no sign-in cookie there's nobody to look up, so the database can stay asleep.
    if (MODE !== "off" && !(await cookies()).get(auth.COOKIE)?.value) {
      if (name === "me") return json({ mode: MODE, user: null });
      if (Object.hasOwn(forVisitors, name)) return json(await forVisitors[name](new URL(req.url).searchParams));
      if (Object.hasOwn(GET_, name)) throw new Say("Sign in first.", 401);
    }
    const fn = Object.hasOwn(GET_, name) ? GET_[name] : null;
    if (!fn) throw new Say("Not found.", 404);
    const c = await context(req, {});
    // A sign-in that has run out is let go, so this browser stops asking the database about it.
    // Not on a test copy, where another server may still know it.
    if (MODE === "live" && name === "me" && !c.user) await setSession("");
    return json(await fn(c));
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    const name = (await params).path.join("/");
    if (Number(req.headers.get("content-length") ?? 0) > 600_000) throw new Say("That's too large to send.", 413);
    const raw = await req.text();
    if (raw.length > 600_000) throw new Say("That's too large to send.", 413);
    const fn = Object.hasOwn(POST_, name) ? POST_[name] : null;
    if (!fn) throw new Say("Not found.", 404);
    // Only this site's own pages may post here with someone's sign-in cookie.
    const origin = req.headers.get("origin");
    if (!origin || new URL(origin).host !== req.headers.get("host") || !req.headers.get("content-type")?.startsWith("application/json"))
      throw new Say("Not allowed.", 403);
    let body: Body;
    try { body = JSON.parse(raw || "{}"); } catch { throw new Say("That didn't come through properly. Try again."); }
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new Say("That didn't come through properly. Try again.");

    const c = await context(req, body);
    await limit(c.db, `any:${c.visitor}`, 300, 600);
    const out = await fn(c);
    if (!PRIVATE.has(name)) soonAfter(() => forget("lists"));
    if (out && typeof out === "object" && "session" in out) {
      const { session, ...rest } = out as Session;
      await setSession(session);
      return json({ ok: true, ...rest });
    }
    return json(out);
  } catch (e) {
    return fail(e);
  }
}
