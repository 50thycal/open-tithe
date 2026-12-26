import { FIELDS, FIELD_BY_ID } from "./catalog";
import type { ChurchReport, Source } from "./types";

/**
 * Lookups a person does by hand, because a site turns AI readers away or needs a visit.
 * Shared by the church page, the queue, the review desk and the server, so all four agree.
 */

export type Kind = "loans" | "permits" | "gear" | "parcels" | "aircraft" | "grants" | "figures" | "other";

export interface Lookup {
  key: string;
  kind: Kind;
  field: string;
  title: string;
  url: string;
  steps: string[];
  why?: string;
  write_down?: string;
  minutes?: number;
  /** Something the person agrees to for themselves by using the page. */
  agree?: string;
  /** Set when nobody should be sent there for now, with the reason. */
  hold?: string;
}

export interface FindRow { what: string; amount?: number; when?: string; end?: string }
export interface Answer {
  found: boolean;
  rows: FindRow[];
  /** From a budget: planned, not actual. */
  planned?: boolean;
  /** The day of the visit or video, for equipment counts. */
  seen?: string;
  quote?: string;
  url: string;
  note?: string;
}

interface KindDef { row: string; what: string; amount?: string; when?: { label: string; as: "date" | "year" }; end?: string; nothing: string }
export const KINDS: Record<Kind, KindDef> = {
  loans: { row: "loan", what: "Lender", amount: "Amount borrowed ($)", when: { label: "Date of the loan", as: "date" }, end: "Date released, if it was", nothing: "No loan on record under these names" },
  permits: { row: "permit", what: "Permit number and the work", amount: "Job value, if shown ($)", when: { label: "Date issued", as: "date" }, nothing: "No permits for this address" },
  parcels: { row: "parcel", what: "Parcel number", amount: "Value shown ($)", when: { label: "Year", as: "year" }, nothing: "No parcels under this name" },
  aircraft: { row: "aircraft", what: "Number, make and model", when: { label: "Year made", as: "year" }, nothing: "No aircraft under this name" },
  grants: { row: "grant", what: "Foundation", amount: "Amount ($)", when: { label: "Tax year", as: "year" }, nothing: "No grants to this church" },
  figures: { row: "figure", what: "Which figure", amount: "Amount ($)", when: { label: "Year", as: "year" }, nothing: "The figures aren't there" },
  other: { row: "line", what: "What it is", amount: "Amount ($)", when: { label: "Year", as: "year" }, nothing: "It isn't there" },
  gear: { row: "item", what: "Item", amount: "How many", nothing: "None of these could be seen" },
};

export const GEAR = ["Cameras or camera angles", "Screens and projectors", "Stage lights", "Speakers", "Mixing desks"];
export const MAX_ROWS = 12;

const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };

// Nobody is asked to copy figures from a site that forbids it, or to sign for this project.
const HOLD: { test: (u: string) => boolean; why: string }[] = [
  { test: (u) => host(u) === "umdata.org", why: "The site doesn't let anyone publish its figures without written approval." },
  { test: (u) => ["ims.jocogov.org", "maps.jocogov.org", "ssc.sedgwickcounty.org", "roddocs.sedgwickcounty.org"].includes(host(u)), why: "The county asks each visitor to certify how its records will be used. Nobody should sign that for this project until that's settled." },
  { test: (u) => host(u) === "jocogov.org", why: "The county is moving its records to a new site, due around January 4, 2027. This one opens again after that." },
  { test: (u) => /visitation\.org\/bulletin/.test(u), why: "The report went only to parishioners, so it isn't public." },
];
const AGREE: Record<string, string> = {
  "registry.faa.gov": "The page says that using it means you agree to be monitored. Go on only if that's fine with you.",
  "jocogov.org": "It needs a free account in your own name, under the county's terms. Go on only if you agree with them.",
  "claycountymo.gov": "Read the search site's terms first, and go on only if you agree with them.",
};

function kindOf(m: NonNullable<ChurchReport["manual_lookups"]>[number]): Kind {
  const all = `${m.steps} ${m.write_down ?? ""}`;
  if (/permit/i.test(all) && ["capital_projects", "production_tech"].includes(m.field)) return "permits";
  if (m.field === "production_tech" && !/amount|cost/i.test(m.write_down ?? "")) return "gear";
  if (m.field === "debt_total" && /deeds? of trust|mortgage/i.test(all)) return "loans";
  if (["property_value", "property_parcels"].includes(m.field)) return "parcels";
  if (host(m.url) === "registry.faa.gov") return "aircraft";
  if (/foundation name/i.test(m.write_down ?? "")) return "grants";
  return FIELD_BY_ID[m.field] ? "figures" : "other";
}

/** Splits the written steps into a list, without breaking on "St. James" or "SW M 150". */
const toSteps = (s: string) => s.split(/(?<!\b(?:St|Mt|Rd|Dr|Ave|Blvd|No|vs))\.\s+(?=[A-Z])/).map((x) => x.trim()).filter(Boolean).map((x) => (/[.!?)]$/.test(x) ? x : `${x}.`));

/** A short, steady id for a lookup: the same church, figure and page always give the same one. */
function keyOf(field: string, url: string): string {
  let h = 2166136261;
  for (const c of `${field}|${url}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return `${field}-${(h >>> 0).toString(36)}`;
}

export function lookupsOf(r: ChurchReport): Lookup[] {
  return (r.manual_lookups ?? []).map((m) => ({
    key: keyOf(m.field, m.url), kind: kindOf(m), field: m.field, url: m.url,
    title: m.finds ?? FIELD_BY_ID[m.field]?.label ?? m.field,
    steps: toSteps(m.steps), minutes: m.minutes, write_down: m.write_down,
    why: m.why?.replace(/^(Person only|Browser AI or person):\s*/i, "").replace(/^./, (c) => c.toUpperCase()),
    agree: AGREE[host(m.url)], hold: HOLD.find((h) => h.test(m.url))?.why,
  }));
}

const year = (s?: string) => (s ?? "").slice(0, 4);
const gearCounts = (a: Answer) => new Map(a.rows.map((r) => [r.what, r.amount ?? 0]));

/**
 * Whether two people found the same thing. Amounts and years must match. What a lender or permit is
 * called may be typed differently, so names alone never decide. Counting equipment from a video or a
 * visit is rougher, so those counts may differ a little.
 */
export function sameAnswer(kind: Kind, a: Answer, b: Answer): boolean {
  if (a.found !== b.found) return false;
  if (!a.found) return true;
  if (kind === "gear") {
    const [x, y] = [gearCounts(a), gearCounts(b)];
    const both = [...x.keys()].filter((k) => y.has(k));
    return both.length >= 2 && both.every((k) => Math.abs(x.get(k)! - y.get(k)!) <= Math.max(1, 0.2 * Math.max(x.get(k)!, y.get(k)!)));
  }
  if (a.rows.length !== b.rows.length || !!a.planned !== !!b.planned) return false;
  const line = (r: FindRow) => [kind === "figures" ? r.what : "", year(r.when), r.amount == null ? "" : Math.round(r.amount), kind === "loans" ? year(r.end) : ""].join("|");
  const [x, y] = [a.rows.map(line).sort(), b.rows.map(line).sort()];
  return x.every((v, i) => v === y[i]);
}

/** One line of an answer in plain words. */
export function rowText(kind: Kind, r: FindRow): string {
  if (kind === "gear") return `${r.what}: ${r.amount}`;
  const what = kind === "figures" ? FIELD_BY_ID[r.what]?.label ?? r.what : r.what;
  return [what, r.amount == null ? "" : `$${r.amount.toLocaleString("en-US")}`, r.when ?? "", kind === "loans" ? (r.end ? `released ${r.end}` : "no release found") : ""].filter(Boolean).join(" · ");
}

/** What the site shows once an answer counts. It travels with the church's report, so AIs see it too. */
export interface PeopleFind {
  lookup: string;
  field: string;
  kind: Kind;
  title: string;
  answer: Answer;
  /** True once a second person found the same thing. */
  checked: boolean;
  by: string[];
  date: string;
  /** For figures: whose record it is. */
  label?: "sourced" | "self_reported";
}

export const checkText = (f: PeopleFind) => (f.by.length > 1 ? "Two people found the same thing." : f.checked ? "Two people's answers differed, and a reviewer settled it." : "One person found this. Nobody has checked it yet.");

/** Adds what people found to a report, and fills figures that were still empty. */
export function withFinds(r: ChurchReport, finds: PeopleFind[]): ChurchReport {
  if (!finds.length) return r;
  const out: ChurchReport = { ...r, fields: { ...r.fields }, people_found: finds };
  for (const f of finds) {
    if (f.kind !== "figures" || !f.answer.found) continue;
    const newest = new Map<string, FindRow>();
    for (const row of f.answer.rows) if (!newest.has(row.what) || year(row.when) > year(newest.get(row.what)!.when)) newest.set(row.what, row);
    for (const [id, row] of newest) {
      const now = out.fields[id];
      if (!FIELD_BY_ID[id] || row.amount == null || typeof now?.value === "number" || now?.status === "held_centrally") continue;
      const source: Source = { type: r.church.website && host(r.church.website) === host(f.answer.url) ? "church_website" : "other", url: f.answer.url, accessed: f.date, ...(f.answer.quote ? { quote: f.answer.quote } : {}) };
      out.fields[id] = {
        status: f.label ?? "self_reported", value: row.amount, ...(row.when ? { year: Number(year(row.when)) } : {}), ...(f.answer.planned ? { planned: true } : {}),
        sources: [source], note: `Looked up by hand. ${checkText(f)}`,
      };
    }
  }
  return out;
}

export const FIGURE_CHOICES = FIELDS.filter((f) => f.unit !== "count").map((f) => ({ id: f.id, label: f.label }));
