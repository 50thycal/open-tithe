import { cache } from "react";
import churches from "./generated/churches.json";
import { getDb, MODE } from "./server/db";
import { withFinds } from "./lookups";
import { shownFinds } from "./server/shown";
import type { ChurchReport } from "./types";

/** The churches kept as files in the repository. */
export const FILES = churches as unknown as ChurchReport[];

/**
 * Files plus the reports accepted on the site. Where both exist, the newer one wins.
 * If the database can't be reached, the site still shows the files.
 */
export const getAll = cache(async (): Promise<ChurchReport[]> => {
  if (MODE === "off") return FILES;
  try {
    const db = await getDb();
    const [rows, finds] = await Promise.all([db.query("select report from published"), shownFinds(db)]);
    const bySlug = new Map(FILES.map((r) => [r.slug, r]));
    for (const { report } of rows as { report: ChurchReport }[]) {
      const file = bySlug.get(report.slug);
      if (!file || report.last_updated >= file.last_updated) bySlug.set(report.slug, report);
    }
    return [...bySlug.values()].map((r) => withFinds(r, finds.get(r.slug) ?? []));
  } catch (e) {
    console.error("published reports unavailable", (e as Error).message);
    return FILES;
  }
});

export async function getChurch(slug: string): Promise<ChurchReport | undefined> {
  return (await getAll()).find((c) => c.slug === slug);
}

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://opentithe.vercel.app").replace(/\/$/, "");
