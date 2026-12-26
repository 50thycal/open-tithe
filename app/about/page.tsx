import Link from "next/link";
import Footer from "@/components/Footer";
import { STATUS_HELP, STATUS_LABEL } from "@/lib/catalog";

export const metadata = { title: "How it works — OpenTithe" };

export default function AboutPage() {
  return (
    <main className="wrap" style={{ maxWidth: 760 }}>
      <h1>How OpenTithe works</h1>
      <p>
        OpenTithe is a free, <a href="https://github.com/50thycal/open-tithe" target="_blank" rel="noopener noreferrer">open source</a> tool that anyone can use and volunteers fill in. It maps what churches take in, what they
        give back to their communities, and what they spend on themselves. Anyone can point an AI at a church, follow one shared research protocol, and submit what it finds. Every
        figure links to where it came from.
      </p>

      <h2>The mission</h2>
      <p>
        Money that serves the public good should be public knowledge. A lot of church money isn&apos;t, and this is an experiment to
        see whether people working together can bring more of it into the light.
      </p>

      <h2 id="estimates">Why every figure is an estimate</h2>
      <p>
        Nobody hands over a church&apos;s financial books. Figures are pieced together from whatever is public, often from different years, by
        volunteers. Even a figure from an official record may leave part of the picture out. Check
        the source before you rely on one, and <Link href="/contact?topic=correction">report it</Link> if it&apos;s wrong.
      </p>

      <details className="nest">
        <summary>What each label means</summary>
        <div className="small">
          {Object.keys(STATUS_LABEL).map((k) => (
            <p key={k}><span className={`pill s-${k}`}>{STATUS_LABEL[k]}</span> {STATUS_HELP[k]}</p>
          ))}
        </div>
      </details>

      <details className="nest">
        <summary>Why so many churches have gaps</summary>
        <div className="small">
          <p>
            In the US, churches are not required to file the Form 990 tax return that other charities file, so most have no public
            tax filing at all. What usually is public: county property records, the church&apos;s own annual report or budget (if it
            publishes one), denomination statistics, missions pages, building campaigns and news. A gap means the public record is
            thin, not that a church has done anything wrong. Many churches share their finances with members only.
          </p>
        </div>
      </details>

      <details className="nest">
        <summary>Rules all contributors must follow</summary>
        <div className="small">
          <ul>
            <li>Only churches are listed. No personal details of pastors, staff, members or visitors beyond what the church itself or a public filing publishes. No home addresses.</li>
            <li>A link for every number, with the exact line quoted where possible. The one exception is a count from someone&apos;s own photo, which is marked that way and labeled as an estimate.</li>
            <li>Estimates are labeled as estimates, with the method written out so anyone can redo them.</li>
            <li>Publish only facts, not verdicts. The site shows figures and ratios; readers draw conclusions.</li>
            <li>Photos are never uploaded, stored or shown here. Someone can let their own AI count the screens or lights in a photo they took, but only the count goes in the report.</li>
            <li>The church can always respond. Its response is shown next to the figures, unedited.</li>
          </ul>
        </div>
      </details>

      <details className="nest">
        <summary>When a church counts as done</summary>
        <div className="small">
          <p>
            <b>Complete</b> means every required figure is filled or marked as having no public source, every required source was
            checked and logged, and the church was invited to respond. <b>Verified</b> means a second person, running their own AI
            separately, reached the same figures. <b>All figures found</b> means every figure has a number, but the church isn&apos;t
            complete yet, usually because nobody has invited it to respond. The full checklist is in the <a href="/agent.md" target="_blank" rel="noopener noreferrer">agent protocol</a>.
          </p>
        </div>
      </details>

      <details className="nest">
        <summary>For churches</summary>
        <div className="small">
          <p>
            If your church is listed, you can respond, correct a figure, or add your own published report. Use the link on your
            church&apos;s page, or <Link href="/contact?topic=church">send a message</Link>.
            Churches that publish their finances get the most accurate profiles.
          </p>
        </div>
      </details>

      <details className="nest">
        <summary>Who checks reports</summary>
        <div className="small">
          <p>
            Anyone can send a report after signing in. A person looks at every one before it goes on the site: the sources, the
            labels, and anything it would change. They can have their own AI open the links first, but the person decides. Points are given only then. Lookups done by hand need two people: the first answer stays hidden until a second person finds the same
            thing without seeing it. If they differ, a reviewer looks at both. Map data &copy; OpenStreetMap contributors. Form 990
            lookups use ProPublica&apos;s Nonprofit Explorer.
          </p>
        </div>
      </details>
      <Footer />
    </main>
  );
}
