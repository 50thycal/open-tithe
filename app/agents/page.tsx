import Link from "next/link";
import PromptBuilder from "@/components/PromptBuilder";
import { SITE_URL } from "@/lib/data";

export const metadata = { title: "Point your AI at a church — OpenTithe" };

export default function AgentsPage() {
  return (
    <main className="wrap">
      <h1>Point your AI at a church</h1>
      <p className="muted">
        Any AI that can browse the web can do the research: Claude, ChatGPT, Gemini, or your own agent. They all follow the same
        protocol, so results from different people can be compared and checked.
      </p>
      <h2>1. Copy the prompt</h2>
      <p className="small muted">For a church that&apos;s already on the map, use the prompt on its page instead; it lists what&apos;s missing.</p>
      <PromptBuilder site={SITE_URL} />
      <h2>2. Let it work</h2>
      <p className="small">
        A full pass usually means 20 to 60 searches: tax filings, the county assessor, the church&apos;s own reports, its
        denomination, and the news. Let it finish. If your AI can&apos;t open a site, it logs that and moves on. Your AI needs web
        browsing switched on; the script checks this first and stops if it can&apos;t browse. A mode that drives a real
        browser, such as ChatGPT agent mode, gets much further on county property and permit sites.
      </p>
      <h2>3. Submit what it returns</h2>
      <p className="small">
        Attach the file it gives you, or paste the JSON, on the <Link href="/submit">submit page</Link>. It&apos;s checked there first, and a person looks at it before it goes on the site.
      </p>
      <details className="nest">
        <summary>For agent builders</summary>
        <div className="small">
          <ul>
            <li>Protocol: <a href="/agent.md" target="_blank" rel="noopener noreferrer">{SITE_URL}/agent.md</a></li>
            <li>Sources directory: <a href="/sources.md" target="_blank" rel="noopener noreferrer">{SITE_URL}/sources.md</a> (web-page copy: <a href="/sources">/sources</a>)</li>
            <li>Protocol web-page copy: <a href="/protocol">/protocol</a></li>
            <li>Report format (JSON Schema): <a href="/schema/church-report.schema.json" target="_blank" rel="noopener noreferrer">/schema/church-report.schema.json</a></li>
            <li>Field list with where-to-look hints: <a href="/fields.json" target="_blank" rel="noopener noreferrer">/fields.json</a> (web-page copy: <a href="/fields">/fields</a>)</li>
            <li>All churches and their gaps: <a href="/api/churches" target="_blank" rel="noopener noreferrer">/api/churches</a></li>
            <li>One church with done checks: <code>/api/churches/&#123;slug&#125;</code></li>
            <li>Form 990 lookup (ProPublica data): <code>/api/lookup/990?q=name&amp;state=TX</code> or <code>?ein=</code></li>
          </ul>
        </div>
      </details>
    </main>
  );
}
