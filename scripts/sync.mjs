// Validates every church file against the schema, then builds the
// bundle the site reads and copies agent-facing files into /public.
// Run with --check to validate only (used by CI and `npm test`).
import { readFileSync, readdirSync, writeFileSync, mkdirSync, copyFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import standalone from "ajv/dist/standalone/index.js";
import addFormats from "ajv-formats";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const checkOnly = process.argv.includes("--check");
const schema = JSON.parse(readFileSync(join(root, "schema/church-report.schema.json"), "utf8"));
const fields = JSON.parse(readFileSync(join(root, "lib/fields.json"), "utf8"));

const ajv = new Ajv2020({ allErrors: true, strict: false, code: { source: true } });
addFormats(ajv);
const validate = ajv.compile(schema);

const churches = [];
let failed = 0;
const fieldIds = new Set(fields.fields.map((f) => f.id));
const read = (dir) =>
  readdirSync(join(root, dir)).filter((f) => f.endsWith(".json")).sort().map((f) => ({ dir, f, doc: JSON.parse(readFileSync(join(root, dir, f), "utf8")) }));
// data/churches is what the site shows. examples/ holds made-up reports that
// show the format: checked here so they stay valid, never put on the site.
for (const { dir, f, doc } of [...read("data/churches"), ...read("examples")]) {
  const example = dir === "examples";
  const errs = [];
  if (example !== !!doc.demo) errs.push(example ? "examples need demo: true" : "made-up examples belong in examples/");
  if (!validate(doc)) errs.push(...validate.errors.map((e) => `${e.instancePath || "/"} ${e.message}`));
  if (doc.slug && `${doc.slug}.json` !== f) errs.push(`file name must be ${doc.slug}.json`);
  for (const k of Object.keys(doc.fields || {})) if (!fieldIds.has(k)) errs.push(`unknown field ${k}`);
  if (errs.length) {
    failed++;
    console.error(`✗ ${dir}/${f}\n  ${errs.join("\n  ")}`);
  } else {
    console.log(`✓ ${dir}/${f}`);
    if (!example) churches.push(doc);
  }
}
if (failed) {
  console.error(`${failed} file(s) failed validation`);
  process.exit(1);
}
if (checkOnly) process.exit(0);

mkdirSync(join(root, "lib/generated"), { recursive: true });
writeFileSync(join(root, "lib/generated/churches.json"), JSON.stringify(churches));
// The same check, written out as plain code. Built in the browser it would need permission to run made-up code, which the site's pages don't have.
writeFileSync(join(root, "lib/generated/matches.js"), (standalone.default ?? standalone)(ajv, validate));
writeFileSync(join(root, "lib/generated/matches.d.ts"), "declare const matches: ((doc: unknown) => boolean) & { errors?: { instancePath: string; message?: string }[] | null };\nexport default matches;\n");
mkdirSync(join(root, "public/schema"), { recursive: true });
copyFileSync(join(root, "schema/church-report.schema.json"), join(root, "public/schema/church-report.schema.json"));
copyFileSync(join(root, "lib/fields.json"), join(root, "public/fields.json"));
// Agents fetch /agent.md on its own, so turn the site paths in it into full URLs.
const site = (process.env.NEXT_PUBLIC_SITE_URL || "https://opentithe.vercel.app").replace(/\/$/, "");
const absolutize = (text) =>
  text
    .replace(/`\/(schema|fields|api|submit|agent|sources)/g, "`" + site + "/$1")
    .replace("All paths are relative to the site you read this file from.", `Site: ${site}`);
writeFileSync(join(root, "public/agent.md"), absolutize(readFileSync(join(root, "protocol/AGENT_PROTOCOL.md"), "utf8")));
writeFileSync(join(root, "public/sources.md"), absolutize(readFileSync(join(root, "protocol/SOURCES.md"), "utf8")));
// The run pack: everything a run needs, pasted straight into the AI's context.
// Some AI page readers summarize long pages instead of returning them word for
// word, so the prompt carries the full text rather than links to it.
const fieldsText = fields.fields
  .map((f) => `- ${f.id} (${f.label})${f.required ? " [required]" : ""}, unit ${f.unit}: ${f.help} Where to look: ${f.where ?? ""}`)
  .join("\n");
writeFileSync(
  join(root, "lib/generated/runpack.json"),
  JSON.stringify({
    protocol: absolutize(readFileSync(join(root, "protocol/AGENT_PROTOCOL.md"), "utf8")),
    sources: absolutize(readFileSync(join(root, "protocol/SOURCES.md"), "utf8")),
    fields: fieldsText,
    schema: JSON.stringify(schema),
  }),
);
console.log(`bundled ${churches.length} church(es)`);
