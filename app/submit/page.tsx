import Link from "next/link";
import Footer from "@/components/Footer";
import Submitter from "@/components/Submitter";

export const metadata = { title: "Submit a report — OpenTithe" };

export default function SubmitPage() {
  return (
    <main className="wrap" style={{ maxWidth: 760 }}>
      <h1>Submit your AI&apos;s report</h1>
      <p className="muted">
        Attach the file your AI made, or paste it. It&apos;s checked here first, then a person looks at it before it goes on the site.
        No AI result yet? <Link href="/queue">Pick a church</Link>.
      </p>
      <p className="small muted">Never put a photo, or a link to one, in a report. This site doesn&apos;t accept or show photos of churches. Did a lookup by hand? Type it in on the church&apos;s page.</p>
      <Submitter />
      <Footer />
    </main>
  );
}
