"use client";
import Link from "next/link";
import { useState } from "react";
import { fits } from "@/lib/find";
import { useMe } from "./api";
import RequestChurch from "./RequestChurch";

interface C { slug: string; name: string; city: string; region: string }
const MOST = 5;

/** People come for their own church, so this is the first thing on the home page. One that isn't here can be asked for on the spot. */
export default function FindChurch({ churches }: { churches: C[] }) {
  const [q, setQ] = useState("");
  const [asking, setAsking] = useState(false);
  const off = useMe()?.mode === "off";
  const typed = q.trim().length > 1;
  const found = typed ? churches.filter((c) => fits(q, c)) : [];
  if (asking) return <RequestChurch start name={q.trim()} onAdded={() => {}} onClose={() => setAsking(false)} />;
  return (
    <div className="findbox" role="search">
      <label htmlFor="find-church">Find your church</label>
      <input id="find-church" type="search" placeholder="Name or city" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" maxLength={80} />
      {typed && (
        <div aria-live="polite">
          {found.slice(0, MOST).map((c) => (
            <Link key={c.slug} href={`/church/${c.slug}`} className="row qrow"><div><strong>{c.name}</strong><div className="small muted">{c.city}, {c.region}</div></div><span className="chev">›</span></Link>
          ))}
          {found.length > MOST && <p className="small muted">{found.length - MOST} more. Add a city or more of the name.</p>}
          {!off && (found.length
            ? <p className="small">Not here? <button className="linkish" onClick={() => setAsking(true)}>Request yours</button></p>
            : <div className="card"><p style={{ marginTop: 0 }}>That one isn&apos;t on the site yet.</p><button className="btn" onClick={() => setAsking(true)}>Request it</button></div>)}
        </div>
      )}
    </div>
  );
}
