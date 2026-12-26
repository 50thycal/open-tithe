import { getAll } from "@/lib/data";
import { summarize } from "@/lib/summary";

export const dynamic = "force-static";
export const revalidate = 3600;

export async function GET() {
  const all = await getAll();
  return Response.json(
    { count: all.length, churches: all.map(summarize) },
    { headers: { "Access-Control-Allow-Origin": "*" } },
  );
}
