import Link from "next/link";
import Footer from "@/components/Footer";
import QueueList from "@/components/QueueList";
import QuickLookups from "@/components/QuickLookups";
import { getAll } from "@/lib/data";
import { lookupsOf } from "@/lib/lookups";
import { summarize } from "@/lib/summary";

export const revalidate = 3600;
export const metadata = { title: "Queue — OpenTithe" };

export default async function QueuePage() {
  const all = (await getAll()).filter((r) => !r.demo);
  const quick = all.flatMap((r) => {
    const done = new Set((r.people_found ?? []).map((f) => f.lookup));
    return lookupsOf(r).filter((l) => !l.hold && !done.has(l.key)).map((l) => ({ slug: r.slug, key: l.key, church: r.church.name, place: `${r.church.city}, ${r.church.region}`, title: l.title, minutes: l.minutes }));
  });
  const unfinished = all.map(summarize)
    .filter((c) => c.stage === "in_progress" || c.stage === "not_started").sort((a, b) => a.figures_found - b.figures_found);
  return (
    <main className="wrap" style={{ maxWidth: 760 }}>
      <h1>Queue</h1>
      <p className="muted" style={{ marginTop: 0 }}>Churches people want looked into. Ask for one, or take one and earn points.</p>
      <QueueList />
      <QuickLookups items={quick} />
      <h2>Started, still missing figures · {unfinished.length}</h2>
      {unfinished.map((c) => (
        <Link key={c.slug} href={`/church/${c.slug}#help`} className="row qrow">
          <div><strong>{c.name}</strong><div className="small muted">{c.city}, {c.region} · {c.figures_found} of {c.figures_total} figures found</div></div>
          <span className="chev">›</span>
        </Link>
      ))}
      <Footer />
    </main>
  );
}
