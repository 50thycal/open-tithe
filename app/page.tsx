import Link from "next/link";
import FindChurch from "@/components/FindChurch";
import Footer from "@/components/Footer";
import ShareButton from "@/components/ShareButton";
import { getAll } from "@/lib/data";
import { progress } from "@/lib/progress";

export const revalidate = 3600;

export default async function Home() {
  const all = await getAll(), p = progress(all);
  const churches = all.filter((r) => !r.demo).map((r) => ({ slug: r.slug, name: r.church.name, city: r.church.city, region: r.church.region })).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <main className="wrap home-page">
      <p className="eyebrow">The mission</p>
      <h1 className="mission">Money that serves the public good should be public knowledge.</h1>
      <p className="lead">
        A lot of church money isn&apos;t. OpenTithe is an experiment in changing that: volunteers and their AIs gather what is
        already public about what a church takes in, gives back and spends on itself.
      </p>
      <FindChurch churches={churches} />
      <div className="actions">
        <Link href="/map" className="btn">Open the map</Link>
        <ShareButton className="btn ghost" />
      </div>

      <Link href="/progress" className="tiles" aria-label="See progress">
        <span className="tile"><b>{p.churches}</b><span>churches started</span></span>
        <span className="tile"><b>{p.allFigures}</b><span>with all figures found</span></span>
        <span className="tile"><b>{p.figuresFound}</b><span>of {p.figuresTotal} figures found</span></span>
      </Link>

      <details className="nest">
        <summary>How much can I trust a figure?</summary>
        <div className="small">
          <p>
            Treat every total as an estimate. Some figures come straight from a public record, some from the church&apos;s own
            reports, and some are worked out by a volunteer. Many are missing. Tap any figure on a church&apos;s page to see which
            kind it is, its year and its source.
          </p>
        </div>
      </details>
      <details className="nest">
        <summary>Does a gap mean something is wrong?</summary>
        <div className="small">
          <p>
            No. US churches don&apos;t have to file the yearly tax return that other charities file, so for most of them there is no
            public record to find. A gap shows what the public can&apos;t see, not what a church has done.
          </p>
        </div>
      </details>
      <Footer />
    </main>
  );
}
