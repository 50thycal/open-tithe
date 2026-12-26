import Account from "@/components/Account";

export const metadata = { title: "Your account — OpenTithe", robots: { index: false } };

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const n = (await searchParams).next;
  // Only a page of this site: one slash, then a letter.
  const next = typeof n === "string" && /^\/[a-z][\w/#-]*$/i.test(n) ? n : "";
  return <main className="wrap" style={{ maxWidth: 560 }}><Account next={next} /></main>;
}
