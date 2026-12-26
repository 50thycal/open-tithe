import { FIELDS, REQUIRED } from "./catalog";
import type { ChurchReport, FieldValue } from "./types";

export const RESOLVED = new Set(["sourced", "self_reported", "estimated", "no_public_source", "held_centrally"]);

export function field(r: ChurchReport, id: string): FieldValue {
  return r.fields[id] ?? { status: "missing" };
}

export function num(r: ChurchReport, id: string): number | null {
  const f = field(r, id);
  if (!RESOLVED.has(f.status) || f.status === "no_public_source" || f.status === "held_centrally") return null;
  return typeof f.value === "number" ? f.value : null;
}

export function missingRequired(r: ChurchReport): string[] {
  return REQUIRED.filter((f) => !RESOLVED.has(field(r, f.id).status)).map((f) => f.id);
}

export function missingAll(r: ChurchReport): string[] {
  return FIELDS.filter((f) => !RESOLVED.has(field(r, f.id).status)).map((f) => f.id);
}

export function completeness(r: ChurchReport): number {
  return Math.round(((REQUIRED.length - missingRequired(r).length) / REQUIRED.length) * 100);
}

/** Source types the protocol says every finished church must show it checked. */
export const REQUIRED_SEARCHES: { id: string; label: string; types: string[] }[] = [
  { id: "tax", label: "Checked for a public tax return (Form 990)", types: ["propublica", "irs_form_990", "candid", "cra_charity_return"] },
  { id: "property", label: "Searched the county assessor by owner name", types: ["county_assessor"] },
  { id: "self", label: "Read the church's own site and any annual report or budget", types: ["church_website", "church_annual_report", "church_budget"] },
  { id: "accreditor", label: "Checked ECFA or MinistryWatch membership", types: ["ecfa", "ministrywatch"] },
  { id: "news", label: "Searched news for building, debt or giving stories", types: ["news"] },
];

export interface DoneCheck { id: string; label: string; pass: boolean; }

export function doneChecks(r: ChurchReport): DoneCheck[] {
  const logged = new Set(r.search_log.map((s) => s.source_type));
  const checks: DoneCheck[] = [
    { id: "fields", label: "Every required figure is filled or marked as having no public source", pass: missingRequired(r).length === 0 },
    ...REQUIRED_SEARCHES.map((s) => ({ id: s.id, label: s.label, pass: s.types.some((t) => logged.has(t)) })),
    { id: "church_asked", label: "The church was invited to respond", pass: (r.church_response?.status ?? "none") !== "none" },
  ];
  return checks;
}

export type Stage = "not_started" | "in_progress" | "all_found" | "complete" | "verified";

export function stage(r: ChurchReport): Stage {
  const pct = completeness(r);
  if (pct === 0) return "not_started";
  if (!doneChecks(r).every((c) => c.pass)) {
    const { found, total } = figuresFound(r);
    return found === total ? "all_found" : "in_progress";
  }
  const researchers = new Set(r.contributions.filter((c) => c.kind === "research").map((c) => c.by));
  const verified = r.contributions.some((c) => c.kind === "verification" && c.agrees && !researchers.has(c.by));
  return verified ? "verified" : "complete";
}

export const STAGE_LABEL: Record<Stage, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  all_found: "All figures found",
  complete: "Complete",
  verified: "Verified",
};

const GIVEN = ["missions_giving", "benevolence", "community_programs", "grants_to_orgs"];

export function fieldYear(r: ChurchReport, id: string): number {
  return field(r, id).year ?? r.fiscal_year;
}

/**
 * Headline numbers. A share of income is shown only when every part is known:
 * a sum of the parts that happen to be public would understate what a church
 * gives or spends, and the page must never imply that a partial figure is the whole.
 */
export function headline(r: ChurchReport) {
  // Gifts seen only in someone else's records (a foundation's grant list) are a sliver of what
  // a church takes in. They stay in their own row and never stand in for "money in".
  const gifts = field(r, "contributions");
  const giftsAreSliver = gifts.status === "sourced" && !!gifts.minimum;
  const incomeId = num(r, "revenue_total") != null ? "revenue_total" : num(r, "contributions") != null && !giftsAreSliver ? "contributions" : null;
  const income = incomeId ? num(r, incomeId) : null;
  const incomeIsGivingOnly = incomeId === "contributions";
  const incomeIsMinimum = incomeId ? !!field(r, incomeId).minimum : false;
  const incomeIsPlanned = incomeId ? !!field(r, incomeId).planned : false;
  const incomeStatus = incomeId ? field(r, incomeId).status : null;
  const incomeYear = incomeId ? fieldYear(r, incomeId) : null;

  // One combined "given back" figure is the default. The four parts are an
  // optional breakdown; they're summed only when there is no combined figure,
  // and a combined line is never added to its own parts.
  const givenKnown = GIVEN.filter((id) => num(r, id) != null);
  const partsSum = givenKnown.length ? givenKnown.reduce((a, id) => a + (num(r, id) ?? 0), 0) : null;
  const partsComplete = givenKnown.length === GIVEN.length && GIVEN.every((id) => !field(r, id).minimum);
  const combined = num(r, "giving_outside_total");
  const givenFromCombined = combined != null;
  const given = givenFromCombined ? combined : partsSum;
  const givenComplete = givenFromCombined ? !field(r, "giving_outside_total").minimum : partsComplete;
  const givenStatus = field(r, "giving_outside_total").status;
  const givenYear = givenFromCombined ? fieldYear(r, "giving_outside_total") : null;

  const givenIsPlanned = givenFromCombined ? !!field(r, "giving_outside_total").planned : givenKnown.some((id) => field(r, id).planned);

  const INSIDE = ["staff_compensation_total", "facilities_costs"];
  const insideKnown = INSIDE.filter((id) => num(r, id) != null);
  const insideIsPlanned = insideKnown.some((id) => field(r, id).planned);
  const inside = insideKnown.length ? insideKnown.reduce((a, id) => a + (num(r, id) ?? 0), 0) : null;
  // Staff pay from one year and building costs from another don't make a total.
  const insideSameYear = new Set(insideKnown.map((id) => fieldYear(r, id))).size <= 1;
  const insideComplete = insideKnown.length === INSIDE.length && insideSameYear && INSIDE.every((id) => !field(r, id).minimum);

  const totalSpend = num(r, "expenses_total");
  const totalSpendIsMinimum = totalSpend != null && !!field(r, "expenses_total").minimum;
  const totalSpendIsPlanned = totalSpend != null && !!field(r, "expenses_total").planned;
  const totalSpendYear = totalSpend != null ? fieldYear(r, "expenses_total") : null;

  const property = num(r, "property_value");
  const other = num(r, "other_assets");
  const owns = property != null || other != null ? (property ?? 0) + (other ?? 0) : null;
  const ownsIsMinimum = owns != null && (property == null || other == null || !!field(r, "property_value").minimum || !!field(r, "other_assets").minimum);
  const ownsYear = property != null ? fieldYear(r, "property_value") : other != null ? fieldYear(r, "other_assets") : null;

  const shareOk = income != null && income > 0 && !incomeIsMinimum && !incomeIsGivingOnly;
  return {
    income, giftsAreSliver, incomeIsGivingOnly, incomeIsMinimum, incomeIsPlanned, incomeStatus, incomeYear,
    given, givenComplete, givenIsPlanned, givenFromCombined, givenStatus, givenYear, givenKnownCount: givenKnown.length, givenTotalCount: GIVEN.length,
    givenShare: shareOk && givenComplete && given != null && (givenYear == null || givenYear === incomeYear) ? given / (income as number) : null,
    inside, insideComplete, insideIsPlanned, totalSpend, totalSpendIsMinimum, totalSpendIsPlanned, totalSpendYear,
    insideShare: shareOk && insideComplete && inside != null && fieldYear(r, INSIDE[0]) === incomeYear ? inside / (income as number) : null,
    owns, ownsIsMinimum, ownsYear,
    ownsWhat: property != null ? (other != null ? "property + other assets" : "property only") : "property not known yet",
    mixedYears: incomeYear != null && ownsYear != null && incomeYear !== ownsYear,
  };
}

/** How many fields hold an actual figure, as opposed to having been looked into. */
export function figuresFound(r: ChurchReport): { found: number; total: number } {
  return { found: FIELDS.filter((f) => num(r, f.id) != null).length, total: FIELDS.length };
}

/** A church with no figures is common and proves nothing, so say what that means instead of "0 of 18". */
export function foundText(found: number, total: number): string {
  return found === 0 ? "nothing public found yet" : `${found} of ${total} figures found`;
}

export function money(v: number | null | undefined, compact = true): string {
  if (v == null) return "—";
  if (!compact) return "$" + Math.round(v).toLocaleString("en-US");
  const a = Math.abs(v);
  if (a >= 1e9) return "$" + (v / 1e9).toFixed(1).replace(/\.0$/, "") + "B";
  if (a >= 1e6) return "$" + (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
  if (a >= 1e3) return "$" + Math.round(v / 1e3) + "K";
  return "$" + Math.round(v);
}

export function pct(v: number | null): string {
  return v == null ? "—" : Math.round(v * 100) + "%";
}
