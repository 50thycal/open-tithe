"use client";
import Link from "next/link";
import { useMe } from "./api";

/** Shown to reviewers only. The choice itself is made on the review desk. */
export default function HideLink({ slug }: { slug: string }) {
  return useMe()?.user?.reviewer ? <> · <Link href={`/review?tab=churches&church=${slug}`}>Hide this page</Link></> : null;
}
