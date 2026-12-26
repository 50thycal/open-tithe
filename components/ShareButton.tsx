"use client";
import { useState } from "react";

/**
 * Shares the page someone is on: the phone's own share sheet where there is one, otherwise the link is copied.
 * Pages only one person can see (their account, the review desk) share the home page instead.
 */
export default function ShareButton({ className = "btn ghost sm" }: { className?: string }) {
  const [said, setSaid] = useState("");
  const say = (s: string) => { setSaid(s); setTimeout(() => setSaid(""), 2500); };
  return (
    <>
      <button
        type="button" className={className} aria-label="Share this page"
        onClick={async () => {
          const own = /^\/(account|review)(\/|$)/.test(location.pathname);
          const url = location.origin + (own ? "/" : location.pathname);
          if (navigator.share) {
            try {
              await navigator.share({ title: own ? "OpenTithe" : document.title, url });
              return;
            } catch (e) {
              // Closing the share sheet isn't a failure.
              if ((e as Error).name === "AbortError") return;
            }
          }
          try {
            await navigator.clipboard.writeText(url);
            say("Link copied");
          } catch {
            say("Couldn't copy. Use the link in your address bar.");
          }
        }}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 15V3m0 0L8 7m4-4 4 4M7 11H5v10h14V11h-2" /></svg>
        <span>Share</span>
      </button>
      <span role="status" className={said ? "toast" : undefined}>{said}</span>
    </>
  );
}
