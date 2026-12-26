// Finds a report in whatever an AI handed back: a bare JSON file, a code block, or a
// whole saved answer with words around it. Goes by what's inside, never by the file's
// ending, because phones save the same text as .json, .txt or .md. The same goes for the
// answer a reviewer's own AI gives after checking a report.

/** Bigger than any real report, and enough for a long saved chat. */
export const MAX_FILE = 2_000_000;

const START = /\{\s*"(?:schema_version|\$schema|slug|church|fiscal_year|fields|search_log|contributions|manual_lookups|campaigns|building_permits|parent_body|church_response|photo_observations|last_updated)"\s*:/g;
/** What a check answer starts with. */
const CHECK_START = /\{\s*"(?:report_code|checks)"\s*:/g;
/** Every prompt ends with this line, so a file holding the prompt is never read as an answer to it. */
export const PROMPT_END = "==================== END OF INSTRUCTIONS ====================";
/** Wide on purpose: phones gray out files whose type isn't listed, and label .json and .md files in different ways. What's inside is checked instead. */
export const ACCEPT = ".json,.txt,.md,.markdown,application/json,text/*,application/octet-stream";

const obj = (v: unknown) => !!v && typeof v === "object" && !Array.isArray(v);
type Test = (s: string) => boolean;
const isReport: Test = (s) => {
  try {
    const d = JSON.parse(s);
    return obj(d) && obj(d.church) && obj(d.fields);
  } catch { return false; }
};
const isCheck: Test = (s) => {
  try {
    const d = JSON.parse(s);
    return obj(d) && typeof d.report_code === "string" && Array.isArray(d.checks);
  } catch { return false; }
};

/** The end of the JSON object that starts at i, or -1 if it never closes. */
function closes(t: string, i: number): number {
  let depth = 0, quoted = false;
  for (; i < t.length; i++) {
    const c = t[i];
    if (quoted) { if (c === "\\") i++; else if (c === '"') quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i + 1;
  }
  return -1;
}

/** The last one wins, because an AI that updates its answer repeats all of it. Null if there is none. */
function find(text: string, start: RegExp, good: Test): string | null {
  const t = text.trim();
  if (good(t)) return t;
  let found: string | null = null, tries = 0, from = 0;
  for (const m of t.matchAll(start)) {
    if (m.index < from) continue;
    if (++tries > 40) break;
    const end = closes(t, m.index);
    if (end < 0) continue;
    const part = t.slice(m.index, end);
    if (good(part)) { found = part; from = end; }
  }
  return found;
}
/** The report's own text. */
export const findReport = (text: string) => find(text, START, isReport);

export type FromFile = { text: string } | { error: string };

/** A file's text after the prompt, if the prompt is in it, or one plain sentence on why it can't be read. */
function fileText(bytes: Uint8Array): { text: string; prompt: boolean } | { error: string } {
  if (!bytes.length) return { error: "That file is empty." };
  if (bytes.length > MAX_FILE) return { error: "That file is over 2 MB, which is too big for a report. Attach only the file your AI made." };
  const wide = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : null;
  // Photos, PDFs and Word files all hold zero bytes or start with a known mark; plain text doesn't.
  const head = String.fromCharCode(...bytes.subarray(0, 5));
  if (!wide && (bytes.includes(0) || head === "%PDF-" || head.startsWith("PK\u0003\u0004")))
    return { error: "That isn't a text file. Attach the .json, .txt or .md file your AI made, not a photo, PDF or Word file." };
  return afterPrompt(new TextDecoder(wide ?? "utf-8").decode(bytes));
}
/** The prompt holds the report format, and sometimes a report, so only what comes after it counts. */
function afterPrompt(text: string) {
  const p = text.lastIndexOf(PROMPT_END);
  return p < 0 ? { text, prompt: false } : { text: text.slice(p + PROMPT_END.length), prompt: true };
}

/** What to put in the box for a file. */
export function readReportFile(bytes: Uint8Array): FromFile {
  const f = fileText(bytes);
  if ("error" in f) return f;
  const found = findReport(f.text);
  if (found) return { text: found };
  if (f.prompt) return { error: "That looks like the prompt from step 1. Attach the file your AI sent back." };
  // Something that was meant to be a report: hand it over as it is, so the check below can say what's wrong with it.
  const start = f.text.search(START);
  if (start >= 0) return { text: f.text.slice(start).replace(/\s*```\s*$/, "").trim() };
  return { error: "There's no report in that file. Ask your AI for the JSON report as a file, then attach that." };
}

/** The answer of a reviewer's AI, from a file or from pasted text. */
export function readCheck(from: Uint8Array | string): FromFile {
  const f = typeof from === "string" ? afterPrompt(from) : fileText(from);
  if ("error" in f) return f;
  const found = find(f.text, CHECK_START, isCheck);
  if (found) return { text: found };
  if (f.prompt) return { error: "That looks like the prompt itself. Attach the file your AI sent back." };
  if (f.text.search(CHECK_START) >= 0) return { error: "That answer is cut off or damaged. Ask your AI for the whole JSON file again." };
  if (findReport(f.text)) return { error: "That's a church report, not your AI's check of one. Attach the file it made from the check prompt." };
  return { error: "There's no check in that. Ask your AI for its answer as a JSON file, then attach that." };
}
