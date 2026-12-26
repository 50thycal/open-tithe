import matches from "@/lib/generated/matches";
import { FIELD_BY_ID } from "./catalog";
import { findReport } from "./reportFile";
import type { ChurchReport } from "./types";

const LINK_KEYS = new Set(["url", "archive_url", "blocked_url", "website"]);

/** Links are shown as real links, so anything but a normal web address is refused. */
function badLinks(v: unknown, path = ""): string[] {
  if (Array.isArray(v)) return v.flatMap((x, i) => badLinks(x, `${path}/${i}`));
  if (!v || typeof v !== "object") return [];
  return Object.entries(v).flatMap(([k, x]) =>
    LINK_KEYS.has(k) && typeof x === "string" && !/^https?:\/\/[^\s]+$/i.test(x) ? [`${path}/${k} must be a web address starting with http`] : badLinks(x, `${path}/${k}`));
}

export type Checked = { ok: true; report: ChurchReport; warnings: string[] } | { ok: false; errors: string[] };

/** The one check every report goes through: in the browser before sending, and again on the server. */
export function checkReport(doc: unknown): Checked {
  const errors: string[] = [];
  if (!matches(doc)) errors.push(...(matches.errors ?? []).slice(0, 25).map((e) => `${e.instancePath || "(top)"} ${e.message}`));
  const r = doc as ChurchReport;
  if (r && typeof r === "object" && r.fields && typeof r.fields === "object")
    for (const k of Object.keys(r.fields)) if (!FIELD_BY_ID[k]) errors.push(`unknown field "${k}"`);
  errors.push(...badLinks(doc));
  if (errors.length) return { ok: false, errors };

  // Soft checks: things that pass the schema but the protocol says to label differently.
  const warnings: string[] = [];
  for (const [k, f] of Object.entries(r.fields)) {
    if (f.status === "sourced" && ["revenue_total", "contributions", "other_income", "expenses_total"].includes(k) && (f.sources ?? []).every((x) => x.type === "denomination_report"))
      warnings.push(`${FIELD_BY_ID[k].label}: statistics a church reports to its denomination are the church's own report. Use "self_reported" unless the denomination recorded this money itself.`);
    if (f.own_photo && (f.status !== "estimated" || f.sources?.length))
      warnings.push(`${FIELD_BY_ID[k].label}: a count from someone's own photo is an estimate with no link. Never link the photo.`);
    if (f.status === "no_public_source" && /blocked|couldn.t open|could not open|captcha|javascript|inaccessible/i.test(f.note ?? ""))
      warnings.push(`${FIELD_BY_ID[k].label}: the note says a source couldn't be opened, so the status should be "blocked", not "no_public_source".`);
  }
  if (Object.values(r.fields).some((f) => f.sources?.some((s) => !s.url))) warnings.push("A source has no link. That's right only where the site already shows it that way. Otherwise send the link, and a reviewer decides if the site shows it.");
  if (r.photo_observations?.length) warnings.push("Photos are never shared here, so leave photo_observations empty and put the counts in the figure's method.");
  for (const c of r.campaigns ?? []) if (!c.period) warnings.push(`Campaign "${c.name}": add the period the goal covers, or "not stated".`);
  return { ok: true, report: r, warnings };
}

export function parseReport(text: string): Checked | null {
  if (!text.trim()) return null;
  // A pasted answer often has words or a code block around the report.
  const t = findReport(text) ?? text.trim().replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "");
  try {
    return checkReport(JSON.parse(t));
  } catch (e) {
    return { ok: false, errors: [`Not valid JSON: ${(e as Error).message}`] };
  }
}
