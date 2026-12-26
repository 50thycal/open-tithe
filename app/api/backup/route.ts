import { makeCopy, stored } from "@/lib/server/backup";
import { getDb, MODE } from "@/lib/server/db";
import { checkJob, NotGitHub } from "@/lib/server/github";
import { limit, Say, tidy } from "@/lib/server/util";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const say = (error: string, status: number) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/** The daily backup job asks for a locked copy, then says it's stored. Nobody else gets an answer. */
export async function POST(req: Request) {
  if (MODE !== "live") return say("Not found.", 404);
  try {
    await checkJob(req.headers.get("authorization"));
    const db = await getDb();
    await limit(db, "backup", 20, 86400);
    const done = new URL(req.url).searchParams.get("stored");
    if (done) { await stored(db, Number(done) || 0); return new Response(null, { status: 204 }); }
    await tidy(db);
    const copy = await makeCopy(db);
    if (!copy) return say("No backup key is set yet.", 409);
    return new Response(new Uint8Array(copy), { headers: { "Content-Type": "application/octet-stream", "Cache-Control": "no-store" } });
  } catch (e) {
    if (e instanceof NotGitHub) return say(`Not allowed: ${e.message}.`, 403);
    if (e instanceof Say) return say(e.message, e.status);
    console.error("backup failed", (e as Error)?.stack ?? e);
    return say("The copy couldn't be made.", 500);
  }
}
