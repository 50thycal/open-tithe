import Review from "@/components/Review";
import { getAll, SITE_URL } from "@/lib/data";

export const dynamic = "force-dynamic";
export const metadata = { title: "Review desk — OpenTithe", robots: { index: false } };

export default async function ReviewPage() {
  const churches = (await getAll()).filter((r) => !r.demo).map((r) => ({ slug: r.slug, name: r.church.name, url: `${SITE_URL}/church/${r.slug}` })).sort((a, b) => a.name.localeCompare(b.name));
  return <main className="wrap" style={{ maxWidth: 760 }}><Review churches={churches} /></main>;
}
