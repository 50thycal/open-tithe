import Footer from "@/components/Footer";
import QueueList from "@/components/QueueList";
import QuickLookups from "@/components/QuickLookups";
import StartedList from "@/components/StartedList";
import { getAll } from "@/lib/data";
import { lookupsOf } from "@/lib/lookups";
import { summarize } from "@/lib/summary";

export const revalidate = 3600;
export const metadata = { title: "Queue — OpenTithe" };

export default async function QueuePage() {
  const all = (await getAll()).filter((r) => !r.demo);
  const quick = all.flatMap((r) => {
    const done = new Set((r.people_found ?? []).map((f) => f.lookup));
    return lookupsOf(r).filter((l) => !l.hold && !done.has(l.key)).map((l) => ({ slug: r.slug, key: l.key, church: r.church.name, city: r.church.city, region: r.church.region, title: l.title, kind: l.kind, minutes: l.minutes }));
  });
  const unfinished = all.map(summarize)
    .filter((c) => c.stage === "in_progress" || c.stage === "not_started")
    .map(({ slug, name, city, region, figures_found, figures_total }) => ({ slug, name, city, region, figures_found, figures_total }));
  return (
    <main className="wrap" style={{ maxWidth: 760 }}>
      <h1>Queue</h1>
      <p className="muted" style={{ marginTop: 0 }}>Churches people want looked into. Ask for one, or take one and earn points.</p>
      <QueueList />
      <QuickLookups items={quick} />
      <StartedList churches={unfinished} />
      <Footer />
    </main>
  );
}
