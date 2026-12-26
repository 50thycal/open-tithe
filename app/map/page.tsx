import Explorer from "@/components/Explorer";
import { getAll } from "@/lib/data";
import { summarize } from "@/lib/summary";

export const revalidate = 3600;
export const metadata = { title: "Map — OpenTithe" };

export default async function MapPage() {
  return <Explorer churches={(await getAll()).map(summarize)} />;
}
