"use client";
import Link from "next/link";
import { useState } from "react";
import { call, useAct } from "./api";
import StateSelect from "./StateSelect";

interface Place { osm_ref: string; name: string; city: string; region: string; street?: string }
type Done = { state: "open" | "pending" | "queued" | "known"; slug?: string; name?: string; id?: string };

export default function RequestChurch({ onAdded, onClose, start = false, name: first = "" }: { onAdded: () => void; onClose?: () => void; start?: boolean; name?: string }) {
  const [open, setOpen] = useState(start);
  const [name, setName] = useState(first);
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  const [found, setFound] = useState<Place[] | null>(null);
  const [byHand, setByHand] = useState(false);
  const [site, setSite] = useState("");
  const [trap, setTrap] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const { busy, error, act } = useAct();

  const close = () => { setOpen(false); setFound(null); setByHand(false); setDone(null); setName(""); setCity(""); setRegion(""); setSite(""); onClose?.(); };
  const add = (body: object) => act(async () => { setDone(await call<Done>("queue/add", { ...body, company: trap })); onAdded(); });

  if (!open) return <button className="btn" onClick={() => setOpen(true)}>Request a church</button>;
  return (
    <div className="card sheet">
      <div className="head"><h2>Request a church</h2><button className="x" onClick={close} aria-label="Close">×</button></div>
      {done ? (
        <div role="status">
          {done.state === "open" && <p className="ok-msg">Added. It&apos;s in the queue for anyone to pick up.</p>}
          {done.state === "pending" && <p className="ok-msg">Sent. A person looks at typed-in requests before they show in the queue.</p>}
          {done.state === "queued" && <p>Someone already asked for that one. It&apos;s in the queue.</p>}
          {done.id && <p>Keep the link to its page and look again in a week or so. It says when someone starts, then leads to the figures. Volunteers do this, so there&apos;s no set date.</p>}
          {done.state === "known" && <p>That one is already on the map: <Link href={`/church/${done.slug}`}>{done.name}</Link>.</p>}
          <div className="actions" style={{ margin: 0 }}>
            {done.id && <Link href={`/queue/${done.id}`} className="btn">Open its page</Link>}
            <button className="btn ghost" onClick={() => { setDone(null); setFound(null); setByHand(false); setName(""); setCity(""); }}>Request another</button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => {
          e.preventDefault();
          if (byHand) add({ name, city, region, website: site });
          else act(async () => setFound((await call<{ places: Place[] }>("queue/search", { name, city, region })).places));
        }}>
          <label>Church name<input type="text" value={name} onChange={(e) => { setName(e.target.value); setFound(null); }} required maxLength={120} autoComplete="off" /></label>
          <label>City<input type="text" value={city} onChange={(e) => { setCity(e.target.value); setFound(null); }} required maxLength={120} autoComplete="off" /></label>
          <StateSelect label="State" value={region} onChange={(v) => { setRegion(v); setFound(null); }} required />
          {byHand && <label>Church&apos;s website, if you know it<input type="text" inputMode="url" value={site} onChange={(e) => setSite(e.target.value)} maxLength={300} autoComplete="off" /></label>}
          <input className="trap" tabIndex={-1} aria-hidden="true" autoComplete="off" name="company" value={trap} onChange={(e) => setTrap(e.target.value)} />
          {(!found || byHand) && <button className="btn" disabled={busy}>{busy ? "One moment…" : byHand ? "Send request" : "Find it"}</button>}
        </form>
      )}
      {!done && found && !byHand && (
        <div>
          {found.length > 0 && <p className="small muted">Pick the right one:</p>}
          {found.map((p) => (
            <button key={p.osm_ref} className="row pick" disabled={busy} onClick={() => add({ osm_ref: p.osm_ref })}>
              <strong>{p.name}</strong><span className="small muted">{p.street ? `${p.street}, ` : ""}{p.city}, {p.region}</span>
            </button>
          ))}
          <p className="small">{found.length ? "Not here? " : "No match on the map. "}<button className="linkish" onClick={() => setByHand(true)}>Type it in instead</button></p>
          <p className="small muted">Church search © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a></p>
        </div>
      )}
      {error && <p className="err-msg" role="alert">{error}</p>}
    </div>
  );
}
