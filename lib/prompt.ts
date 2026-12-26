import { FIELD_BY_ID } from "./catalog";
import pack from "./generated/runpack.json";

/** Pulls a two-letter state code out of "City, ST" or a full address. */
export function stateFrom(place: string): string | null {
  const m = place.match(/,\s*([A-Z]{2})\b(?:\s+\d{5})?\s*$/) || place.match(/,\s*([A-Z]{2})\b/);
  return m ? m[1] : null;
}

/** The name to search filings by: drops a " - campus" or ", campus" suffix or a "(...)" note, but keeps hyphens inside words ("Latter-day"). */
export function searchName(name: string): string {
  return name.replace(/\s+[-–]\s+.*$/, "").replace(/,\s.*$/, "").replace(/\s*\(.*$/, "").trim() || name;
}

export interface PromptOpts { site: string; name: string; place: string; slug?: string; missing?: string[]; existing?: string }

// The short part shown on the page. Some AI page readers return a summary of a
// long page instead of its text, so the full protocol, field list, report
// format and sources directory travel inside the prompt itself (see runPack).
export function agentPrompt(opts: PromptOpts): string {
  const { site, name, place, slug, missing } = opts;
  const st = stateFrom(place);
  const lookup = `${site}/api/lookup/990?q=${encodeURIComponent(searchName(name))}${st ? `&state=${st}` : ""}`;
  const lines = [
    `You are researching a church's public finances for OpenTithe, an open, crowd-sourced transparency project.`,
    ``,
    `Church: ${name}, ${place}.`,
    ``,
    `The full instructions are included below this message (or in the attached file): the protocol, the field list, the report format (JSON schema) and the sources directory. Read all of them before you start and follow the protocol as written, starting with "Before you start". Don't rely on a summary of them.`,
    ``,
    `Live data links to open during the run:`,
    `- Form 990 lookup for this church's name: ${lookup}`,
  ];
  if (slug) {
    lines.push(opts.existing
      ? `- What is already known about this church is included below as EXISTING REPORT (also at ${site}/api/churches/${slug}).`
      : `- What is already known about this church: ${site}/api/churches/${slug}`);
  } else {
    lines.push(`- Churches already on the site (check it isn't there under another name): ${site}/api/churches`);
  }
  lines.push(``, `Then:`);
  if (slug && missing && missing.length) {
    lines.push(`- Start from the existing report, keep what is there, and fill: ${missing.map((m) => FIELD_BY_ID[m]?.label ?? m).join(", ")}.`);
  }
  lines.push(
    `- Return ONE JSON file that validates against the report format, with a source link for every number and a search_log of everything you checked, including what found nothing.`,
    `- Give me that JSON as a downloadable .json file if you can make files here. If you can't, put all of it in one code block with nothing else in it, so I can copy it with one button. Never shorten it with "...".`,
    `- Do every lookup you can yourself, search forms included. If a site's rules bar AI, or it shows a human check, terms to accept or a sign-in, stop there and log why; don't look for a way around it. Only what is left goes in "manual_lookups", and at the end as the short to-do list the protocol describes.`,
    `- Only churches are listed: use only public information about the church as an organization. Publish only facts, not verdicts. No personal details of staff, members or visitors. Don't contact anyone or submit anything.`,
    `- Near the start, ask me once whether I have photos of the inside to count equipment from, as the protocol says. No photo, and no link to one, ever goes in the report.`,
    `- End with the plain-language summary, the count of fields by status, the gaps list and the to-do list the protocol asks for.`,
  );
  return lines.join("\n");
}

/** The whole thing: the short prompt plus every document a run needs, word for word. */
export function runPack(opts: PromptOpts): string {
  return [
    agentPrompt(opts),
    ``,
    `==================== PROTOCOL (${opts.site}/protocol) ====================`,
    pack.protocol,
    ``,
    `==================== FIELD LIST (${opts.site}/fields) ====================`,
    pack.fields,
    ``,
    `==================== REPORT FORMAT, JSON SCHEMA (${opts.site}/schema/church-report.schema.json) ====================`,
    pack.schema,
    ``,
    `==================== SOURCES DIRECTORY (${opts.site}/sources) ====================`,
    pack.sources,
    ``,
    ...(opts.existing
      ? [``, `==================== EXISTING REPORT (${opts.site}/api/churches/${opts.slug}) ====================`, opts.existing]
      : []),
    ``,
    `==================== END OF INSTRUCTIONS ====================`,
  ].join("\n");
}
