import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import AnswerView from "@/components/AnswerView";
import CopyBox from "@/components/CopyBox";
import FieldList from "@/components/FieldList";
import HideLink from "@/components/HideLink";
import Footer from "@/components/Footer";
import PersonLookups from "@/components/PersonLookups";
import ShareButton from "@/components/ShareButton";
import Stats from "@/components/Stats";
import { FILES, getChurch, SITE_URL } from "@/lib/data";
import { checkText, lookupsOf } from "@/lib/lookups";
import { completeness, doneChecks, figuresFound, foundText, headline, missingAll, money, pct, stage, STAGE_LABEL } from "@/lib/metrics";
import { sharing } from "@/lib/og";
import { SOURCE_LABEL, STATUS_LABEL } from "@/lib/catalog";
import { agentPrompt, runPack } from "@/lib/prompt";
import type { ChurchReport } from "@/lib/types";
import { STAGE_COLOR } from "@/lib/summary";

export const revalidate = 3600;

export function generateStaticParams() {
  return FILES.map((c) => ({ slug: c.slug }));
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const r = await getChurch((await params).slug);
  if (!r) return { title: "Not found — OpenTithe" };
  const { found, total } = figuresFound(r);
  return {
    title: `${r.church.name} — OpenTithe`,
    description: `What's public about the money at this church in ${r.church.city}, ${r.church.region}: ${found} of ${total} figures found so far. Every figure is an estimate and shows its source.`,
    ...sharing(`/og/${r.slug}`, `${r.church.name}, ${r.church.city}, ${r.church.region}`),
  };
}

// When a headline figure is unknown, say why if every field behind it shares
// a reason (held by a parent body, or no public source); otherwise "not known yet".
function unknownSub(r: ChurchReport, ids: string[]): string {
  const st = ids.map((id) => r.fields[id]?.status ?? "missing");
  if (st.every((s) => s === "held_centrally")) return STATUS_LABEL.held_centrally.toLowerCase();
  if (st.every((s) => s === "no_public_source")) return STATUS_LABEL.no_public_source.toLowerCase();
  return "not known yet";
}

export default async function ChurchPage({ params }: { params: Promise<{ slug: string }> }) {
  const r = await getChurch((await params).slug);
  if (!r) notFound();
  const h = headline(r);
  const st = stage(r);
  const checks = doneChecks(r);
  const missing = missingAll(r);
  const c = r.church;
  const { found, total } = figuresFound(r);
  const answered = new Set((r.people_found ?? []).map((f) => f.lookup));
  const left = lookupsOf(r).filter((l) => !answered.has(l.key));
  const looks = left.filter((l) => !l.hold), held = left.filter((l) => l.hold);
  const place = `${c.city}, ${c.region}${c.country !== "US" ? `, ${c.country}` : ""}`;
  const write = (topic: string) => `/contact?topic=${topic}&church=${r.slug}`;

  return (
    <main className="wrap">
      <p className="small"><Link href="/map">← Map</Link></p>
      <div className="head">
        <div>
          <h1>{c.name}</h1>
          <div className="muted">
            {place}
            {c.denomination ? ` · ${c.denomination}` : ""}
            {c.website ? <> · <a href={c.website} target="_blank" rel="noopener noreferrer nofollow">website</a></> : null}
          </div>
          <div style={{ marginTop: 10 }}><ShareButton /></div>
        </div>
        <div style={{ minWidth: 200 }}>
          <div className="small" style={{ color: STAGE_COLOR[st], fontWeight: 700 }}>{STAGE_LABEL[st]} · {st === "all_found" ? `${found} of ${total}` : `${completeness(r)}% looked into · ${foundText(found, total)}`}{checks.some((k) => !k.pass) && completeness(r) === 100 ? ` · ${checks.filter((k) => !k.pass).length} done check${checks.filter((k) => !k.pass).length === 1 ? "" : "s"} left` : ""}</div>
          <div className="bar" style={{ marginTop: 6 }}><i style={{ width: `${completeness(r)}%` }} /></div>
          <div className="small muted" style={{ marginTop: 4 }}>Fiscal year {r.fiscal_year} · updated {r.last_updated}</div>
        </div>
      </div>

      {found === 0 && (
        <p className="card small">
          <b>Nothing public found yet.</b> This church hasn&apos;t published money figures that contributors could find, and US
          churches don&apos;t have to. That is common, and it isn&apos;t a sign that anything is wrong.
        </p>
      )}

      <Stats
        items={[
          {
            key: "in", label: "Money in", value: (h.incomeIsMinimum ? "≥ " : "") + money(h.income),
            sub: h.income == null ? (h.giftsAreSliver ? "only a few gifts traced" : unknownSub(r, ["revenue_total", "contributions"])) : `${h.incomeYear}${h.incomeIsPlanned ? " budget" : ""} · ${h.incomeIsGivingOnly ? "giving only" : STATUS_LABEL[h.incomeStatus ?? "missing"].toLowerCase()}`,
            explain: (h.incomeIsGivingOnly
              ? "Total income isn't known yet, so this shows tithes and offerings only."
              : "Total income for the year: giving plus fees, rent, tuition and investment income.")
              + (h.giftsAreSliver && h.income == null ? " Only gifts listed in a foundation's records were found. They're in the list below, and they're far less than the whole." : "")
              + (h.incomeStatus === "self_reported" ? " The church reported this figure itself (for example to its denomination); no outside body checked it." : "")
              + (h.incomeIsPlanned ? " It comes from a budget: what the church planned, not what it ended up with." : "")
              + (h.incomeIsMinimum ? " Only part of the total was found, so the real figure is higher." : ""),
          },
          {
            key: "given", label: "Given back", value: h.given == null ? "—" : (h.givenComplete ? "" : "≥ ") + money(h.given),
            sub: h.givenShare != null
              ? `${pct(h.givenShare)} of ${h.incomeIsPlanned ? "planned income" : "money in"}`
              : h.givenFromCombined
                ? `${h.givenYear}${h.givenIsPlanned ? " budget" : ""} · ${STATUS_LABEL[h.givenStatus].toLowerCase()}`
                : h.givenKnownCount > 0
                  ? `${h.givenKnownCount} of ${h.givenTotalCount} parts known`
                  : h.givenStatus === "no_public_source" || h.givenStatus === "held_centrally"
                    ? STATUS_LABEL[h.givenStatus].toLowerCase()
                    : "not known yet",
            explain: `Everything the church gives outside itself in a year: missions, direct aid to people in need, free community programs and grants to charities, as one figure. Where a source breaks it out, the parts are listed below. Money sent to a denomination is listed separately and not counted here.${h.givenComplete ? "" : " Only part of it is known, so no share of income is shown; a missing part is unknown, not zero."}${h.givenIsPlanned ? " It comes from a budget: what the church planned to give." : ""}`,
          },
          {
            key: "inside", label: "Spent inside",
            value: h.inside != null && (h.insideComplete || h.totalSpend == null) ? (h.insideComplete ? "" : "≥ ") + money(h.inside) : h.totalSpend != null ? (h.totalSpendIsMinimum ? "≥ " : "") + money(h.totalSpend) : "—",
            sub: h.insideShare != null ? `${pct(h.insideShare)} of ${h.incomeIsPlanned ? "planned income" : "money in"}`
              : h.inside != null && (h.insideComplete || h.totalSpend == null) ? (h.insideIsPlanned ? "partial, from a budget" : "partial")
              : h.totalSpend != null ? `${h.totalSpendYear}${h.totalSpendIsPlanned ? " budget" : ""} · total spending`
              : unknownSub(r, ["staff_compensation_total", "facilities_costs", "expenses_total"]),
            explain: (!(h.inside != null && (h.insideComplete || h.totalSpend == null)) && h.totalSpend != null
              ? "Staff pay and building costs aren't all known, so this shows the church's total spending for the year, which also includes anything it gives outside. "
              : "Staff pay plus building and upkeep for the year. ")
              + "Every church has these costs; the useful question is how they compare with what is given back. A share of income is shown only when both parts and total income are known."
              + (h.insideIsPlanned || (h.totalSpendIsPlanned && !h.insideComplete) ? " It comes at least partly from a budget: what the church planned to spend." : ""),
          },
          {
            key: "owns", label: "Owns", value: h.owns == null ? "—" : (h.ownsIsMinimum ? "≥ " : "") + money(h.owns),
            sub: h.owns == null ? "not known yet" : `${h.ownsYear} · ${h.ownsWhat}`,
            explain: "Property value (county market value where available) plus cash, investments and other assets where known. Assessed values often differ from what a building would sell for."
              + (h.mixedYears ? ` Note: money in is from ${h.incomeYear} and property from ${h.ownsYear}.` : ""),
          },
        ]}
      />

      {looks.length > 0 && (
        <a href="#person" className="row qrow needs">
          <div><strong>Needs a person · {looks.length} {looks.length === 1 ? "lookup" : "lookups"}</strong><div className="small muted">What an AI couldn&apos;t get. Each takes a few minutes.</div></div>
          <span className="chev">›</span>
        </a>
      )}

      <FieldList fields={r.fields} fiscalYear={r.fiscal_year} />

      {r.people_found && r.people_found.length > 0 && (
        <details className="nest">
          <summary>Found by people · {r.people_found.length}</summary>
          <div className="small">
            {r.people_found.map((f) => (
              <div key={f.lookup} style={{ marginBottom: 12 }}>
                <b>{f.title}</b>
                <AnswerView kind={f.kind} answer={f.answer} />
                <p className={f.checked ? "ok-msg" : "muted"} style={{ margin: 0 }}>{checkText(f)} <span className="muted" style={{ fontWeight: 400 }}>{f.by.join(" and ")} · {f.date}</span></p>
              </div>
            ))}
          </div>
        </details>
      )}

      {r.campaigns && r.campaigns.length > 0 && (
        <details className="nest">
          <summary>Fundraising campaigns · {r.campaigns.length} · goals, not money received</summary>
          <div className="small">
            {r.campaigns.map((k, i) => (
              <div key={i} style={{ marginBottom: 10 }}>
                <b>{k.name}</b>: goal {money(k.goal, false)}{k.period ? ` · ${k.period}` : ""}
                {k.parts && k.parts.length > 0 && (
                  <ul>{k.parts.map((p, j) => <li key={j}>{p.label}: {money(p.goal, false)}{p.purpose ? ` — ${p.purpose}` : ""}</li>)}</ul>
                )}
                <div className="muted">
                  Raised so far: {k.raised && typeof k.raised.value === "number" ? money(k.raised.value, false) : "not published"} ·{" "}
                  {k.sources.map((s, j) => <a key={j} href={s.url} target="_blank" rel="noopener noreferrer nofollow">{j ? ", " : ""}source</a>)}
                </div>
              </div>
            ))}
            <p className="muted">A goal is what the church hopes to raise. It isn&apos;t counted in money in or spending.</p>
          </div>
        </details>
      )}

      {r.building_permits && r.building_permits.items.length > 0 && (() => {
        const bp = r.building_permits!;
        const byDate = [...bp.items].sort((a, b) => (b.issued ?? "").localeCompare(a.issued ?? ""));
        const main = byDate.filter((x) => x.main);
        const line = (x: (typeof bp.items)[number], i: number) => (
          <li key={i}>
            {x.issued ? x.issued.slice(0, 4) : "no date"} · {x.work}
            {typeof x.job_value === "number" ? ` · permit valuation ${money(x.job_value, false)}` : ""}
            <span className="muted"> · {x.address} · {x.permit}</span>
          </li>
        );
        return (
          <details className="nest" open>
            <summary>Building permits · {bp.items.length} · approved work, not cost</summary>
            <div className="small">
              {main.length > 0 && <><b>Main buildings</b><ul>{main.map(line)}</ul></>}
              <details className="nest">
                <summary>All {bp.items.length} permits</summary>
                <div><ul>{byDate.map(line)}</ul></div>
              </details>
              <p className="muted">
                {bp.note ? bp.note + " " : ""}A permit shows what the city approved, not what was built or what it cost.{" "}
                {bp.sources.map((s, j) => <a key={j} href={s.url} target="_blank" rel="noopener noreferrer nofollow">{j ? ", " : ""}source</a>)}
              </p>
            </div>
          </details>
        );
      })()}

      {r.parent_body && (
        <details className="nest">
          <summary>Parent body · {r.parent_body.name}</summary>
          <div className="small">
            <p style={{ marginTop: 0 }}>{r.parent_body.relation}</p>
            {r.parent_body.figures && r.parent_body.figures.length > 0 && (
              <ul>
                {r.parent_body.figures.map((g, i) => (
                  <li key={i}>
                    {g.label}: {money(g.value, false)}{g.year ? ` · ${g.year}` : ""}{g.covers ? ` · ${g.covers}` : ""} ·{" "}
                    {g.sources.map((s, j) => <a key={j} href={s.url} target="_blank" rel="noopener noreferrer nofollow">{j ? ", " : ""}source</a>)}
                  </li>
                ))}
              </ul>
            )}
            <p className="muted">These are the larger body&apos;s own figures, shown for context. They are never counted as this church&apos;s money.</p>
          </div>
        </details>
      )}

      {(looks.length > 0 || held.length > 0) && <>
        <h2 id="person">Needs a person</h2>
        {looks.length > 0 && <p className="small muted" style={{ marginTop: 0 }}>Tap one for the steps, then type in what you find. It goes on the page once a second person finds the same thing.</p>}
        <PersonLookups slug={r.slug} looks={looks} />
        {held.length > 0 && (
          <details className="nest">
            <summary>On hold · {held.length}</summary>
            <div className="small">{held.map((l) => <p key={l.key}><b>{l.title}.</b> {l.hold}</p>)}</div>
          </details>
        )}
      </>}

      <h2 id="help">Help finish this church</h2>
      <details className="nest" open={st === "not_started" || st === "in_progress"}>
        <summary>Point your AI at it{missing.length ? ` · ${missing.length} gaps` : ""}</summary>
        <div>
          <p className="small muted">Paste this into Claude, ChatGPT or any AI with web access. It returns a JSON file you can submit.</p>
          <CopyBox text={agentPrompt({ site: SITE_URL, name: c.name, place, slug: r.slug, missing })} full={runPack({ site: SITE_URL, name: c.name, place, slug: r.slug, missing, existing: JSON.stringify(r) })} fileName={`opentithe-${r.slug}.md`} />
          <p className="small"><Link href="/submit">Submit the result</Link></p>
        </div>
      </details>
      <details className="nest">
        <summary>What counts as done</summary>
        <div>
          {checks.map((k) => (
            <div key={k.id} className={`check ${k.pass ? "ok" : "no"}`}>
              <span className="ic">{k.pass ? "✓" : "✗"}</span><span>{k.label}</span>
            </div>
          ))}
          <p className="small muted">After that, a second person running their own AI independently has to reach the same figures for the church to show as Verified.</p>
        </div>
      </details>
      <details className="nest">
        <summary>Where contributors looked · {r.search_log.length}</summary>
        <div>
          <ul className="small">
            {r.search_log.map((s, i) => (
              <li key={i}>
                <b>{SOURCE_LABEL[s.source_type] ?? s.source_type}</b>: {s.result.replace("_", " ")} <span className="muted">({s.date})</span>
                <div className="muted">{s.query}{s.note ? ` — ${s.note}` : ""}</div>
              </li>
            ))}
          </ul>
        </div>
      </details>
      {r.photo_observations && r.photo_observations.length > 0 && (
        <details className="nest">
          <summary>Visit photos · {r.photo_observations.length}</summary>
          <div>
            {r.photo_observations.map((p, i) => (
              <div key={i} className="small" style={{ marginBottom: 8 }}>
                <a href={p.url} target="_blank" rel="noopener noreferrer nofollow">{p.area} photo</a> <span className="muted">· {p.taken}</span>
                <ul>{p.items.map((it, j) => (
                  <li key={j}>{it.count ? `${it.count} × ` : ""}{it.item}{it.unit_price_low != null ? ` · $${it.unit_price_low.toLocaleString()}–$${(it.unit_price_high ?? it.unit_price_low).toLocaleString()} each` : ""}</li>
                ))}</ul>
              </div>
            ))}
          </div>
        </details>
      )}
      <details className="nest">
        <summary>The church&apos;s response · {r.church_response?.status === "responded" ? "responded" : r.church_response?.status === "invited" ? "invited, no reply yet" : "not asked yet"}</summary>
        <div className="small">
          {r.church_response?.status === "responded" ? (
            <p>{r.church_response.summary} {r.church_response.url && <a href={r.church_response.url} target="_blank" rel="noopener noreferrer nofollow">Full response</a>}</p>
          ) : (
            <p>{r.church_response?.status === "invited" ? `The church was invited to respond on ${r.church_response.date}.` : "The church hasn't been asked yet."} Responses are shown here next to the figures, unedited.</p>
          )}
          {!r.demo && <p>Are you from this church? <Link href={write("church")}>Respond or correct a figure</Link>.</p>}
        </div>
      </details>
      <details className="nest">
        <summary>Contributors · {r.contributions.length}</summary>
        <div>
          <ul className="small">
            {r.contributions.map((k, i) => (
              <li key={i}>{k.by}{k.agent ? ` with ${k.agent}` : ""} · {k.kind.replace("_", " ")}{k.kind === "verification" ? (k.agrees ? " (agreed)" : " (disagreed)") : ""} · {k.date}{k.summary ? ` — ${k.summary}` : ""}</li>
            ))}
          </ul>
        </div>
      </details>
      <p className="small muted" style={{ marginTop: 24 }}>
        Something wrong? <Link href={write("correction")}>Report it</Link> ·{" "}
        <a href={`/api/churches/${r.slug}`} target="_blank" rel="noopener noreferrer">Raw JSON</a>
        <HideLink slug={r.slug} />
      </p>
      <Footer />
    </main>
  );
}
