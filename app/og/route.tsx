import { ogImage } from "@/lib/og";

export const dynamic = "force-static";

export function GET() {
  return ogImage({
    title: "Money that serves the public good should be public knowledge.",
    sub: "An experiment in church money transparency",
    foot: "Every figure is an estimate and shows where it came from.",
  });
}
