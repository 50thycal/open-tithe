import { FILES, getChurch } from "@/lib/data";
import { figuresFound } from "@/lib/metrics";
import { ogImage } from "@/lib/og";

export const dynamic = "force-static";
export const revalidate = 86400;

export function generateStaticParams() {
  return FILES.map((c) => ({ slug: c.slug }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const r = await getChurch((await params).slug);
  if (!r) return new Response("Not found", { status: 404 });
  const { found, total } = figuresFound(r);
  return ogImage({
    title: r.church.name,
    sub: `${r.church.city}, ${r.church.region}`,
    foot: `${found} of ${total} public money figures found. Every one is an estimate with its source.`,
    share: found / total,
  });
}
