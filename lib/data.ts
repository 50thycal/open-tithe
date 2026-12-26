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
 * If the database can't be reached this fails on purpose: the pages already made stay up as they are,
 * and a church a reviewer has hidden can't come back because of an outage.
 */
const load = cache(async (): Promise<{ all: ChurchReport[]; hidden: Set<string> }> => {
  if (MODE === "off") return { all: FILES, hidden: new Set() };
  const db = await getDb();
  const [rows, finds, hidden] = await Promise.all([db.query("select report from published"), shownFinds(db), db.query("select slug from hidden_churches")]);
  const bySlug = new Map(FILES.map((r) => [r.slug, r]));
  for (const { report } of rows as { report: ChurchReport }[]) {
    const file = bySlug.get(report.slug);
    if (!file || report.last_updated >= file.last_updated) bySlug.set(report.slug, report);
  }
  return { all: [...bySlug.values()].map((r) => withFinds(r, finds.get(r.slug) ?? [])), hidden: new Set(hidden.map((h) => h.slug as string)) };
});

/** Every church the site shows. Pages, counts and public data all come from here. */
export async function getAll(): Promise<ChurchReport[]> {
  const { all, hidden } = await load();
  return all.filter((r) => !hidden.has(r.slug));
}

export async function getChurch(slug: string): Promise<ChurchReport | undefined> {
  return (await getAll()).find((c) => c.slug === slug);
}

/** Hidden churches too. Only for the review desk and for keeping records right, never for a public page. */
export const getEvery = async () => (await load()).all;
export const getAny = async (slug: string) => (await getEvery()).find((c) => c.slug === slug);
export const isHidden = async (slug: string) => (await load()).hidden.has(slug);

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://opentithe.vercel.app").replace(/\/$/, "");
