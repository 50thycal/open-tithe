import { SOURCE_LABEL } from "@/lib/catalog";
import type { Source } from "@/lib/types";

/** A source's title, as a link when the site shows one. */
export function SourceLink({ s, text }: { s: Source; text?: string }) {
  const name = text ?? (s.title || SOURCE_LABEL[s.type] || s.url || s.type);
  return s.url ? <a href={s.url} target="_blank" rel="noopener noreferrer nofollow">{name}</a> : <span>{name} <span className="muted">(no link)</span></span>;
}

/** Short "source, source" links for the end of a line. */
export function SourceLinks({ sources }: { sources: Source[] }) {
  return <>{sources.map((s, i) => <span key={i}>{i ? ", " : ""}<SourceLink s={s} text="source" /></span>)}</>;
}

/** Why some of these have no link. One line, however many share the reason. */
export function NoLink({ sources }: { sources: Source[] }) {
  const why = [...new Set(sources.flatMap((s) => (!s.url && s.no_link ? [s.no_link] : [])))];
  return why.length ? <p className="small"><b>Why there&apos;s no link:</b> {why.join(" ")}</p> : null;
}
