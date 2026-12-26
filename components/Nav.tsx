"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMe } from "./api";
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
      {me && me.mode !== "off" && (
        <Link href="/account" className="acct" aria-current={on("/account") ? "page" : undefined}>
          {me.user ? <><b>{me.user.username}</b> · {me.user.points} pts</> : "Sign in"}
        </Link>
      )}
    </header>
  );
}
