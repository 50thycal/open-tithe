import { FILES, getChurch } from "@/lib/data";
import { completeness, doneChecks, missingAll, missingRequired, stage } from "@/lib/metrics";

export const dynamic = "force-static";
export const revalidate = 3600;

export function generateStaticParams() {
  return FILES.map((c) => ({ slug: c.slug }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const r = await getChurch((await params).slug);
  if (!r) return Response.json({ error: "not found" }, { status: 404, headers: { "Access-Control-Allow-Origin": "*" } });
  return Response.json(
    {
      status: {
        stage: stage(r),
        completeness: completeness(r),
        missing_required: missingRequired(r),
        missing_any: missingAll(r),
        done_checks: doneChecks(r),
      },
      report: r,
    },
    { headers: { "Access-Control-Allow-Origin": "*" } },
  );
}
