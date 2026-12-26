import TextDoc from "@/components/TextDoc";
export const metadata = { title: "Sources directory — OpenTithe" };
export const dynamic = "force-static";
export default function SourcesPage() {
  return <TextDoc file="sources.md" />;
}
