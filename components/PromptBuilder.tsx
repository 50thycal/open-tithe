"use client";
import { useEffect, useState } from "react";
import CopyBox from "./CopyBox";
import StateSelect from "./StateSelect";
import { agentPrompt, runPack } from "@/lib/prompt";

export default function PromptBuilder({ site }: { site: string }) {
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [region, setRegion] = useState("");
  useEffect(() => {
    const n = new URLSearchParams(window.location.search).get("name");
    if (n) setName(n);
  }, []);
  const opts = { site, name: name || "[church name]", place: city || region ? `${city || "[city]"}, ${region || "[state]"}` : "[city, state]" };
  return (
    <div className="card">
      <div className="grid cols">
        <input type="text" placeholder="Church name" aria-label="Church name" value={name} onChange={(e) => setName(e.target.value)} />
        <input type="text" placeholder="City" aria-label="City" value={city} onChange={(e) => setCity(e.target.value)} />
        <StateSelect value={region} onChange={setRegion} label="State" hideLabel />
      </div>
      <div style={{ marginTop: 10 }}>
        <CopyBox text={agentPrompt(opts)} full={runPack(opts)} fileName={`opentithe-${(name || "church").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.md`} />
      </div>
    </div>
  );
}
