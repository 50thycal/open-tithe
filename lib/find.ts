import { STATES } from "./states";

const words = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f'’.]/g, "").replace(/&/g, " and ").split(/[^a-z0-9]+/).filter(Boolean).map((w) => (w === "saint" ? "st" : w === "mount" ? "mt" : w));
// Said by almost everyone and never what tells two churches apart.
const FILLER = new Set(["the", "of", "in", "at", "and", "church"]);

/**
 * Whether what someone typed fits a church: every word they typed starts a word of its name, city or state.
 * "saint pauls" finds "St. Paul's", and "first baptist church of austin" doesn't fail on "of".
 */
export function fits(typed: string, c: { name: string; city: string; region: string; denomination?: string }): boolean {
  const all = words(typed), t = all.filter((w) => !FILLER.has(w));
  const has = words(`${c.name} ${c.city} ${c.region} ${STATES[c.region] ?? ""} ${c.denomination ?? ""}`);
  if (!all.length) return true;
  return (t.length ? t : all).every((w) => has.some((h) => h.startsWith(w)));
}
