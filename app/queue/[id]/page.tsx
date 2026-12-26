import Link from "next/link";
import QueueItem from "@/components/QueueItem";
import { SITE_URL } from "@/lib/data";

export const metadata = { title: "Requested church — OpenTithe", robots: { index: false } };

export default async function RequestPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <main className="wrap" style={{ maxWidth: 760 }}>
      <p className="small"><Link href="/queue">← Queue</Link></p>
      <QueueItem id={(await params).id} site={SITE_URL} />
    </main>
  );
}
