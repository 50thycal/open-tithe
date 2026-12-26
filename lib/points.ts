import { FIELDS } from "./catalog";
import { num } from "./metrics";
import type { ChurchReport } from "./types";

export const POINTS = { firstReport: 50, perFigure: 5, secondCheck: 30, lookup: 10 };

/** What an accepted report earns. Only figures that weren't known before count, so resending a report earns nothing. */
export function pointsFor(before: ChurchReport | undefined, after: ChurchReport): { amount: number; reason: string } {
  const figures = FIELDS.filter((f) => num(after, f.id) != null && (!before || num(before, f.id) == null)).length;
  const checks = (r?: ChurchReport) => (r?.contributions ?? []).filter((c) => c.kind === "verification").length;
  const second = !!before && checks(after) > checks(before);
  const parts: string[] = [];
  let amount = figures * POINTS.perFigure;
  if (!before) { amount += POINTS.firstReport; parts.push("first report"); }
  if (second) { amount += POINTS.secondCheck; parts.push("second check"); }
  if (figures) parts.push(`${figures} new ${figures === 1 ? "figure" : "figures"}`);
  return { amount, reason: parts.join(", ") || "no new figures" };
}
