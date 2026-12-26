import { readFileSync } from "node:fs";
import { join } from "node:path";

// Renders a generated text file from /public as a plain HTML page, so AI
// browsers that won't open .md files can still read it. Read at build time.
export default function TextDoc({ file }: { file: string }) {
  const text = readFileSync(join(process.cwd(), "public", file), "utf8");
  // Split out URLs, leaving trailing punctuation (", . ;") outside the link.
  const parts = text.split(/(https?:\/\/[^\s`|)]*[^\s`|),.;:])/g);
  return (
    <main className="wrap" style={{ maxWidth: 900 }}>
      <p className="small muted">Plain copy of <a href={`/${file}`} target="_blank" rel="noopener noreferrer">/{file}</a>.</p>
      <pre style={{ background: "transparent", padding: 0, fontSize: "0.85rem" }}>
        {parts.map((p, i) => (/^https?:\/\//.test(p) ? <a key={i} href={p} target="_blank" rel="noopener noreferrer nofollow">{p}</a> : p))}
      </pre>
    </main>
  );
}
