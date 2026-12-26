import Leaders from "@/components/Leaders";
import Footer from "@/components/Footer";
import ProgressList from "@/components/ProgressList";
import { getAll } from "@/lib/data";
import { STAGE_LABEL, type Stage } from "@/lib/metrics";
import { progress } from "@/lib/progress";
import { STAGE_COLOR, summarize } from "@/lib/summary";

export const revalidate = 3600;
export const metadata = { title: "Progress — OpenTithe" };

const ORDER: Stage[] = ["verified", "complete", "all_found", "in_progress", "not_started"];

export default async function ProgressPage() {
  const all = await getAll();
  const p = progress(all);
  const rows = all.map(summarize).sort((a, b) => b.figures_found - a.figures_found || a.name.localeCompare(b.name));
  return (
    <main className="wrap" style={{ maxWidth: 760 }}>
      <h1>Progress</h1>
      <div className="tiles four">
        <span className="tile"><b>{p.finished}</b><span>{p.finished === 1 ? "church" : "churches"} finished</span></span>
        <span className="tile"><b>{p.byStage.all_found}</b><span>with all figures found</span></span>
        <span className="tile"><b>{p.byStage.in_progress}</b><span>in progress</span></span>
        <span className="tile"><b>{p.figuresFound}</b><span>of {p.figuresTotal} figures found</span></span>
      </div>
      {ORDER.filter((s) => p.byStage[s] > 0).length > 1 && <div className="stack" role="img" aria-label={ORDER.map((s) => `${STAGE_LABEL[s]}: ${p.byStage[s]}`).join(", ")}>
        {ORDER.filter((s) => p.byStage[s] > 0).map((s) => (
          <i key={s} style={{ flex: p.byStage[s], background: STAGE_COLOR[s] }} />
        ))}
      </div>}
      <details className="nest">
        <summary>What counts as finished</summary>
        <div className="small">
          <p>
            Every required figure is filled or marked as having no public source, every required place was searched, and the church
            was invited to respond. A second person reaching the same figures makes it <b>Verified</b>.
          </p>
          <p>
            <b>All figures found</b> comes just before that: every figure has a number, but something on the list is still open,
            usually asking the church.
          </p>
        </div>
      </details>

      <Leaders />

      <h2>Church by church</h2>
      <ProgressList churches={rows} />
      <Footer />
    </main>
  );
}
