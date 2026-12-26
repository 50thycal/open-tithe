import Link from "next/link";
import ContactForm from "@/components/ContactForm";
import Footer from "@/components/Footer";
import { getAll } from "@/lib/data";
import { publicAddress } from "@/lib/server/mail";

export const metadata = { title: "Contact — OpenTithe" };

export default async function ContactPage({ searchParams }: { searchParams: Promise<{ church?: string | string[]; topic?: string | string[] }> }) {
  const p = await searchParams;
  const one = (v?: string | string[]) => (typeof v === "string" ? v : "");
  const churches = (await getAll()).filter((r) => !r.demo).map((r) => ({ slug: r.slug, name: r.church.name })).sort((a, b) => a.name.localeCompare(b.name));
  const address = publicAddress();
  return (
    <main className="wrap" style={{ maxWidth: 640 }}>
      <h1>Contact</h1>
      <p className="muted" style={{ marginTop: 0 }}>OpenTithe is a free, open source tool filled in by volunteers. Questions, corrections and churches&apos; own numbers are all welcome. Got an idea for the site? <Link href="/ideas">Suggest it</Link>.</p>
      <ContactForm churches={churches} church={one(p.church)} topic={one(p.topic)} />
      {address && <p className="small muted">Or email <a href={`mailto:${address}`}>{address}</a>.</p>}
      <h2>More information</h2>
      <details className="nest"><summary>You&apos;re from a church listed here</summary><div className="small">
        <p>Say what&apos;s wrong or missing, or send a link to your own report. Your response is shown next to the figures, unedited. Being listed doesn&apos;t mean anyone has accused your church of anything.</p>
      </div></details>
      <details className="nest"><summary>You found a mistake</summary><div className="small">
        <p>Say which figure, what it should be, and where that can be seen. A person looks at it before anything changes.</p>
      </div></details>
      <details className="nest"><summary>What OpenTithe is</summary><div className="small">
        <p>An experiment to see whether people working together can bring more church finances into the light. It isn&apos;t an audit, a watchdog rating or legal advice, and it isn&apos;t part of any church or government. <Link href="/about">How it works</Link></p>
      </div></details>
      <details className="nest"><summary>What happens to your message</summary><div className="small">
        <p>Your message, and your email if you give one, are stored privately so a volunteer reviewer can answer. They&apos;re never shown on the site or passed on. Ask, and they&apos;ll be deleted. <Link href="/privacy">More on privacy</Link></p>
      </div></details>
      <Footer />
    </main>
  );
}
