"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { pagesChanged, refreshMe, useMe } from "./api";
import ShareButton from "./ShareButton";

const TABS = [
  { href: "/map", label: "Map", d: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14" },
  { href: "/queue", label: "Queue", d: "M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" },
  { href: "/progress", label: "Progress", d: "M4 20V11m5 9V5m5 15v-7m5 7V8" },
  { href: "/contact", label: "Contact", d: "M4 6h16v12H4zM4 7l8 6 8-6" },
];

/** Links sit in the top bar on a computer and in a bottom tab bar on a phone. */
export default function Nav() {
  const path = usePathname() ?? "/";
  const me = useMe();
  const reviewer = !!me?.user?.reviewer, news = me?.user?.messages ?? 0;
  // A reviewer who comes back to an open tab sees what arrived meanwhile.
  useEffect(() => {
    if (!reviewer) return;
    const look = () => { if (document.visibilityState === "visible") refreshMe(); };
    document.addEventListener("visibilitychange", look);
    return () => document.removeEventListener("visibilitychange", look);
  }, [reviewer]);
  // After a change to the public pages, the next link or Back loads the page in full instead of the browser's older copy.
  useEffect(() => {
    const click = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a");
      if (!pagesChanged() || !a?.href || a.target || a.hasAttribute("download") || a.origin !== location.origin || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); e.stopPropagation();
      location.assign(a.href);
    };
    const back = () => { if (pagesChanged()) location.reload(); };
    window.addEventListener("click", click, true);
    window.addEventListener("popstate", back);
    return () => { window.removeEventListener("click", click, true); window.removeEventListener("popstate", back); };
  }, []);
  const on = (href: string) => path === href || path.startsWith(href + "/");
  return (
    <header className="nav">
      <Link href="/" className="brand">Open<span>Tithe</span></Link>
      <nav className="tabs" aria-label="Main">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} aria-current={on(t.href) ? "page" : undefined}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={t.d} /></svg>
            {t.label}
          </Link>
        ))}
      </nav>
      <ShareButton className="share" />
      {news > 0 && (
        <Link href="/review?tab=messages" className="news" aria-label={`${news} new ${news === 1 ? "message" : "messages"}`}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d={TABS[3].d} /></svg>{news}<span> new</span>
        </Link>
      )}
      {me && me.mode !== "off" && (
        <Link href="/account" className="acct" aria-current={on("/account") ? "page" : undefined}>
          {me.user ? <><b>{me.user.username}</b><span> · {me.user.points} pts</span></> : "Sign in"}
        </Link>
      )}
    </header>
  );
}
