import Link from "next/link";
import Footer from "@/components/Footer";

export const metadata = { title: "Terms — OpenTithe", description: "What the figures on OpenTithe are and aren't, what people may send in, and how to get something fixed or taken down." };

export default function TermsPage() {
  return (
    <main className="wrap" style={{ maxWidth: 760 }}>
      <h1>Terms</h1>
      <p className="muted" style={{ marginTop: 0 }}>Last changed December 26, 2026</p>
      <p>
        OpenTithe is a free, open source tool that anyone can use and volunteers fill in. It&apos;s an experiment: <b>every figure here is an estimate</b> pieced together from public sources, and
        it may be wrong, old or incomplete. Check the source before you rely on one.
      </p>
      <ul>
        <li>OpenTithe isn&apos;t part of, or endorsed by, any church or denomination listed here.</li>
        <li>Nothing here is legal, financial or tax advice, an audit or a rating.</li>
        <li>A missing figure doesn&apos;t mean a church did anything wrong. Most US churches don&apos;t have to publish their finances.</li>
        <li>If something is wrong, <Link href="/contact?topic=correction">report it</Link> and a volunteer will look at it.</li>
      </ul>

      <details className="nest" id="takedown">
        <summary>Getting something fixed or taken down</summary>
        <div className="small">
          <p>
            Anyone can ask, whether they&apos;re from the church or not. Use the <Link href="/contact?topic=correction">contact page</Link> and say
            which page and figure you mean, what&apos;s wrong, and where the right figure can be seen if there is one. Leave an email address if
            you want an answer.
          </p>
          <p>
            A volunteer reads every request. Wrong figures are corrected, and anything that breaks the rules for contributors, such as a
            home address or one person&apos;s pay, is taken down. A church&apos;s own response is shown next to its figures, unedited.
          </p>
        </div>
      </details>

      <details className="nest">
        <summary>What you may send in</summary>
        <div className="small">
          <p>If you send in a report, a lookup or an idea:</p>
          <ul>
            <li>Send only what anyone can see without signing in, from sources whose own rules allow it.</li>
            <li>Give a link for every number. Label estimates as estimates.</li>
            <li>Only churches are listed. Leave out home addresses, any one person&apos;s pay, and anything about someone&apos;s private life. Never name or locate missionaries.</li>
            <li>Publish only facts, not verdicts.</li>
            <li>Don&apos;t send anything you know is false, anything stolen or leaked, or links meant to harm someone&apos;s device.</li>
          </ul>
          <p>
            A person checks reports before they go on the site. Anything sent in can be turned down, edited or removed. By sending something, you
            let OpenTithe show, change and share it for free.
          </p>
        </div>
      </details>

      <details className="nest">
        <summary>Accounts</summary>
        <div className="small">
          <p>
            Keep your password and recovery code to yourself. Don&apos;t use a second account to check your own work, pose as someone else, or
            pick a username that&apos;s someone else&apos;s name or meant to insult. An account that breaks these terms can be removed. Points have no
            cash value. You can delete your account at any time.
          </p>
        </div>
      </details>

      <details className="nest">
        <summary>Quotes, sources and who owns them</summary>
        <div className="small">
          <p>
            Short quotes from annual reports, public records and websites belong to whoever published them. They&apos;re shown with a link so
            anyone can check a figure. Church names belong to the churches and are used only to say who a page is about. Map data is
            &copy; OpenStreetMap contributors, and Form 990 lookups use ProPublica&apos;s Nonprofit Explorer. If something of yours is
            shown here and shouldn&apos;t be, <Link href="/contact?topic=correction">report it</Link>.
          </p>
        </div>
      </details>

      <details className="nest">
        <summary>The site itself</summary>
        <div className="small">
          <p>
            The site is free, and it comes as it is. Its code is <a href="https://github.com/50thycal/open-tithe" target="_blank" rel="noopener noreferrer">open source</a>, so anyone can use, copy or change it. It may change, break or close, and links lead to other people&apos;s sites. These terms may
            change too; the date at the top says when they last did. What the site keeps about you is on the <Link href="/privacy">privacy page</Link>.
          </p>
        </div>
      </details>
      <Footer />
    </main>
  );
}
