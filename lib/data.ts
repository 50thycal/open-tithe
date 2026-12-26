import { cache } from "react";
import churches from "./generated/churches.json";
import { withFinds, type PeopleFind } from "./lookups";
import { kept } from "./server/cached";
import { getDb, MODE, type Db } from "./server/db";
import { shownFinds } from "./server/shown";
import type { ChurchReport } from "./types";

/** The churches kept as files in the repository. */
export const FILES = churches as unknown as ChurchReport[];

interface Rows { reports: ChurchReport[]; finds: [string, PeopleFind[]][]; hidden: string[] }
interface All { all: ChurchReport[]; hidden: Set<string> }

async function read(db: Db): Promise<Rows> {
  const [rows, finds, hidden] = await Promise.all([db.query("select report from published"), shownFinds(db), db.query("select slug from hidden_churches")]);
  return { reports: rows.map((r) => r.report as ChurchReport), finds: [...finds], hidden: hidden.map((h) => h.slug as string) };
}

/** Files plus the reports accepted on the site. Where both exist, the newer one wins. */
function join({ reports, finds, hidden }: Rows): All {
  const bySlug = new Map(FILES.map((r) => [r.slug, r]));
  for (const report of reports) {
    const file = bySlug.get(report.slug);
    if (!file || report.last_updated >= file.last_updated) bySlug.set(report.slug, report);
  }
  const found = new Map(finds);
  return { all: [...bySlug.values()].map((r) => withFinds(r, found.get(r.slug) ?? [])), hidden: new Set(hidden) };
}

/**
 * If the database can't be reached, both of these fail on purpose: the pages already made stay up as they are,
 * and a church a reviewer has hidden can't come back because of an outage.
 */
const now = cache(async (): Promise<All> => (MODE === "off" ? { all: FILES, hidden: new Set() } : join(await read(await getDb()))));
const keptRows = kept("churches", read);
const shown = cache(async (): Promise<ChurchReport[]> => {
  if (MODE === "off") return FILES;
  const { all, hidden } = join(await keptRows());
  return all.filter((r) => !hidden.has(r.slug));
});

/** Every church the site shows. Pages, counts and public data all come from here, without asking the database each time. */
export const getAll = () => shown();
export const getChurch = async (slug: string): Promise<ChurchReport | undefined> => (await getAll()).find((c) => c.slug === slug);

/** Straight from the database, hidden churches too. Only for the review desk and for keeping records right, never for a public page. */
export const getEvery = async () => (await now()).all;
export const getAny = async (slug: string) => (await getEvery()).find((c) => c.slug === slug);
export const isHidden = async (slug: string) => (await now()).hidden.has(slug);

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || "https://opentithe.vercel.app").replace(/\/$/, "");
