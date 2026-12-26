"use client";
import { useEffect, useState, useSyncExternalStore } from "react";

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Me { mode: "live" | "preview" | "off"; user: { id: string; username: string; points: number; reviewer: boolean } | null }

// One shared copy of who is signed in, so the top bar and the page never disagree.
let me: Me | null = null;
let asked = false;
const subs = new Set<() => void>();

// A preview link keeps its throwaway data inside one server, so its requests go one at a time to stay on it.
let line: Promise<unknown> = Promise.resolve();
export function call<T = any>(path: string, body?: unknown): Promise<T> {
  if (me?.mode !== "preview") return send<T>(path, body);
  const p = line.then(() => send<T>(path, body));
  line = p.catch(() => {});
  return p;
}

async function send<T>(path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/v1/${path}`, body === undefined ? undefined : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Couldn't reach the site. Check your connection and try again.");
  }
  const out = await res.json().catch(() => null);
  // Signed out since the page loaded: show the sign-in link again instead of an error on every press.
  if (res.status === 401 && me?.user && path !== "login" && path !== "recover") { me = { ...me, user: null }; subs.forEach((f) => f()); }
  if (!res.ok) throw new Error(out?.error ?? "Something went wrong. Try again in a minute.");
  return out as T;
}

export async function refreshMe() {
  asked = true;
  me = await call<Me>("me").catch((): Me => me ?? { mode: "off", user: null });
  subs.forEach((f) => f());
}
export function useMe(): Me | null {
  const v = useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => me, () => null);
  useEffect(() => { if (!asked) refreshMe(); }, []);
  return v;
}

/** Loads one thing from the site and can load it again. */
export function useLoad<T>(path: string | null): { data: T | null; error: string; reload: () => Promise<void> } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!path) return;
    let stale = false;
    call<T>(path).then((d) => { if (!stale) { setData(d); setError(""); } }, (e) => { if (!stale) setError(e.message); });
    return () => { stale = true; };
  }, [path, n]);
  return { data, error, reload: async () => setN((x) => x + 1) };
}

/** Runs one action at a time and keeps its error message. */
export function useAct() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const act = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  };
  return { busy, error, act, setError };
}

export const day = (d: string) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric" });
