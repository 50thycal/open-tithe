import Link from "next/link";
import Footer from "@/components/Footer";
import IdeaBox from "@/components/IdeaBox";

export const metadata = { title: "Suggest an improvement — OpenTithe" };

export default function IdeasPage() {
  return (
    <main className="wrap" style={{ maxWidth: 640 }}>
      <h1>Suggest an improvement</h1>
      <p className="muted" style={{ marginTop: 0 }}>What would make this easier or more useful? Anyone can send an idea, no account needed.</p>
      <IdeaBox>
        <details className="nest"><summary>What happens to your idea</summary><div className="small">
          <p>A person reads it first. If it&apos;s shown here, everyone can read it, so leave out anything private. For a wrong figure or a question you want answered, use <Link href="/contact">Contact</Link>.</p>
        </div></details>
      </IdeaBox>
      <Footer />
    </main>
  );
}
