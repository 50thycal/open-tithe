import Link from "next/link";
import Footer from "@/components/Footer";
import { publicAddress } from "@/lib/server/mail";

export const metadata = { title: "Privacy — OpenTithe", description: "What OpenTithe keeps about people who visit, make an account or write in, who else handles it, and how to have it deleted." };

export default function PrivacyPage() {
  return (
    <main className="wrap" style={{ maxWidth: 760 }}>
      <h1>Privacy</h1>
      <p className="muted" style={{ marginTop: 0 }}>Last changed December 26, 2026</p>
      <p>
        You can read everything here without an account. <b>There are no ads and no trackers, and nothing about you is sold.</b> An
        account needs no email address and no real name.
      </p>
      <ul>
        <li><b>Everyone can see:</b> your username, your points, and what you add to the site.</li>
        <li><b>Only volunteer reviewers see:</b> messages you send through the contact page.</li>
        <li><b>You can delete:</b> your account, at any time, on <Link href="/account">your account page</Link>.</li>
      </ul>

      <details className="nest">
        <summary>If you make an account</summary>
        <div className="small">
          <p>
            The site keeps your username, scrambled copies of your password and recovery code that can&apos;t be turned back into the real ones, the
            date you joined, your points, and the reports and lookups you send. Volunteer reviewers can see that list, but never your password or code.
          </p>
          <p>
            A reviewer can change a username that doesn&apos;t belong here, or remove the account. A blocked name stays on a list so nobody can take it again.
          </p>
          <p>
            Your username shows next to reports and lookups you add, on churches you take from the queue, and on the leaderboard. It shows
            on an idea only if you ask for that.
          </p>
          <p>
            With no email address on file, a forgotten password can only be reset with the recovery code you were given when you joined.
          </p>
        </div>
      </details>

      <details className="nest">
        <summary>If you send in a report or a file</summary>
        <div className="small">
          <p>
            The site keeps the report. An attached file is read on your own device, and only the report inside it is sent, never the file or its
            name. Photos are never uploaded, stored or shown here. A person checks each report and can have their own AI look over its
            figures and links; your username isn&apos;t part of what the AI gets.
          </p>
        </div>
      </details>

      <details className="nest">
        <summary>If you send a message</summary>
        <div className="small">
          <p>
            The site keeps your message, and your name and email address if you give them, so a volunteer reviewer can answer. They&apos;re never shown on the site.
            They stay until you <Link href="/contact">ask for them to be deleted</Link>.{publicAddress() ? " Email to and from the site goes through a Gmail account kept for this project." : ""}
          </p>
        </div>
      </details>

      <details className="nest">
        <summary>Cookies and visits</summary>
        <div className="small">
          <p>
            Signing in sets one cookie, which keeps you signed in for up to 30 days. There are no others.
          </p>
          <p>
            To stop spam, the site turns your internet address into a scrambled code that changes every day, and counts how often it&apos;s
            used. Only things you send or press are counted this way, not the pages you read. The address itself isn&apos;t kept, and the counts are cleared daily. A lookup you send in keeps that day&apos;s code with
            it, so one person can&apos;t easily answer twice.
          </p>
        </div>
      </details>

      <details className="nest">
        <summary>Who else handles it</summary>
        <div className="small">
          <ul>
            <li><b>Vercel</b> runs the site and keeps its own short technical records of visits, such as internet addresses.</li>
            <li><b>Neon</b> stores the database: accounts, reports, lookups, ideas and messages.</li>
            <li><b>GitHub</b> keeps a daily backup of that database for 14 days, in a private place. It&apos;s locked, and only a key held by a volunteer reviewer opens it.</li>
            <li><b>OpenStreetMap</b> supplies the map, so your browser asks it for the pictures. When you look for a church to request, the site sends it the name and city you typed, not who you are.</li>
            <li><b>ProPublica</b> gets the name typed into a Form 990 lookup, not who typed it.</li>
          </ul>
          <p>Links to sources go to other sites, which have their own rules.</p>
        </div>
      </details>

      <details className="nest" id="delete">
        <summary>Deleting what the site has</summary>
        <div className="small">
          <p>
            Deleting your account removes it at once, with your points and anything still waiting to be checked. Reports already on the site
            stay, credited to &ldquo;former-volunteer&rdquo;. Lookups and ideas already there stay without your name. For anything else, such as
            a message or a copy of what the site has about you, <Link href="/contact">send a message</Link>.
          </p>
          <p>
            Something deleted can stay in the locked backups for up to 14 more days, then it&apos;s gone from there too. If a backup ever has to be put back,
            what was deleted since it was made gets deleted again.
          </p>
        </div>
      </details>

      <details className="nest">
        <summary>If a church page says something about you</summary>
        <div className="small">
          <p>
            Only churches are listed, and pay is shown only as a total. If you find a personal detail about anyone,{" "}
            <Link href="/contact?topic=correction">report it</Link> and it will be taken down.
          </p>
        </div>
      </details>
      <Footer />
    </main>
  );
}
