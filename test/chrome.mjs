// A real Chrome, the one already on the test machine, driven directly so nothing extra is installed.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** Tries until it works, for up to 15 seconds, then fails with the last reason. */
export async function until(what, f) {
  let last = "";
  for (let i = 0; i < 75; i++) { try { const v = await f(); if (v) return v; } catch (e) { last = e.message; } await wait(200); }
  assert.fail(`Never happened: ${what}. ${last}`);
}

export async function openChrome(port, size = "390,844") {
  const dir = mkdtempSync(join(tmpdir(), "chrome-"));
  const chrome = spawn(process.env.CHROME ?? "google-chrome", ["--headless=new", "--no-sandbox", `--remote-debugging-port=${port}`, `--user-data-dir=${join(dir, "profile")}`, `--window-size=${size}`, "about:blank"], { stdio: "ignore" });
  process.on("exit", () => chrome.kill());
  const tab = await until("Chrome started", async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"));
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let n = 0; const waiting = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); waiting.delete(d.id); };
  const cmd = (method, params = {}) => new Promise((ok, no) => { waiting.set(++n, (d) => (d.error ? no(new Error(`${method}: ${d.error.message}`)) : ok(d.result))); ws.send(JSON.stringify({ id: n, method, params })); });
  const run = async (expression) => { const r = await cmd("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };
  return { dir, cmd, run };
}
