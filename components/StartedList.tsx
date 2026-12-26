"use client";
import Link from "next/link";
import { useState } from "react";
import { byPlace } from "@/lib/states";
import type { ChurchSummary } from "@/lib/summary";
import SortBy from "./SortBy";

type C = Pick<ChurchSummary, "slug" | "name" | "city" | "region" | "figures_found" | "figures_total">;
const SORTS = { fewest: "Fewest found", most: "Most found", name: "Name", state: "State" };
type Sort = keyof typeof SORTS;

export default function StartedList({ churches }: { churches: C[] }) {
  const [sort, setSort] = useState<Sort>("fewest");
  const name = (a: C, b: C) => a.name.localeCompare(b.name);
  const list = [...churches].sort((a, b) => (sort === "name" ? 0 : sort === "state" ? byPlace(a, b) : (a.figures_found - b.figures_found) * (sort === "most" ? -1 : 1)) || name(a, b));
  return (
    <>
      <SortBy title={`Still missing figures · ${churches.length}`} options={SORTS} value={sort} onChange={setSort} />
      {list.map((c) => (
        <Link key={c.slug} href={`/church/${c.slug}#help`} className="row qrow">
          <div><strong>{c.name}</strong><div className="small muted">{c.city}, {c.region} · {c.figures_found} of {c.figures_total} figures found</div></div>
          <span className="chev">›</span>
        </Link>
      ))}
    </>
  );
}
