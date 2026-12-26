import { ImageResponse } from "next/og";

// The picture that shows when a link is shared. It never carries money figures: apps keep these pictures for
// good, so a figure corrected later would live on in old messages.
export const OG_SIZE = { width: 1200, height: 630 };

export function ogImage({ title, sub, foot, share }: { title: string; sub: string; foot: string; share?: number }) {
  const size = title.length > 70 ? 56 : title.length > 44 ? 68 : 84;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#faf8f4", color: "#1d1b18", padding: "56px 72px", borderTop: "18px solid #2f5d50" }}>
        <div style={{ display: "flex", fontSize: 38 }}>Open<span style={{ color: "#2f5d50" }}>Tithe</span></div>
        <div style={{ display: "flex", flexDirection: "column", flexGrow: 1, justifyContent: "center" }}>
          <div style={{ display: "flex", fontSize: size, lineHeight: 1.1, letterSpacing: "-0.03em" }}>{title}</div>
          <div style={{ display: "flex", fontSize: 36, color: "#6b665e", marginTop: 22 }}>{sub}</div>
        </div>
        {share !== undefined && (
          <div style={{ display: "flex", width: "100%", height: 18, borderRadius: 9, background: "#e6e1d8", marginBottom: 22 }}>
            <div style={{ display: "flex", width: `${Math.round(share * 100)}%`, height: 18, borderRadius: 9, background: "#2f5d50" }} />
          </div>
        )}
        <div style={{ display: "flex", fontSize: 30, color: "#3d3932" }}>{foot}</div>
      </div>
    ),
    OG_SIZE,
  );
}

/** What every page says about itself when its link is shared. Titles and descriptions come from the page. */
export const sharing = (image: string, alt: string) => ({
  openGraph: { siteName: "OpenTithe", type: "website" as const, locale: "en_US", images: [{ url: image, ...OG_SIZE, alt }] },
  twitter: { card: "summary_large_image" as const },
});
