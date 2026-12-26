import TextDoc from "@/components/TextDoc";
export const metadata = { title: "Agent protocol — OpenTithe" };
export const dynamic = "force-static";
export default function ProtocolPage() {
  return <TextDoc file="agent.md" />;
}
