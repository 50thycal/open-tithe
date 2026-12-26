import { createPublicKey, verify, type webcrypto } from "node:crypto";

/**
 * GitHub signs a short-lived note for each of its jobs, saying which repository, branch and file it runs from.
 * Checking that note means no password has to be made, stored or passed around for the daily backup.
 */
const ISSUER = "https://token.actions.githubusercontent.com";
export const AUDIENCE = "opentithe-backup";
// Only for the tests, which sign their own notes. The host never sets either one.
const issuer = () => (process.env.VERCEL ? ISSUER : process.env.BACKUP_TEST_ISSUER || ISSUER);
/** The repository this site was deployed from. Empty when it wasn't deployed from one. */
export const repository = () => process.env.VERCEL_GIT_REPO_ID || (process.env.VERCEL ? "" : process.env.BACKUP_TEST_REPO) || "";

export class NotGitHub extends Error {}
const read = (s: string) => JSON.parse(Buffer.from(s, "base64url").toString());

export async function checkJob(header: string | null): Promise<void> {
  const [h, p, s, ...more] = (header ?? "").replace(/^Bearer /i, "").split(".");
  if (!h || !p || !s || more.length) throw new NotGitHub("no note");
  let head: { alg?: string; kid?: string }, c: Record<string, unknown>;
  try { head = read(h); c = read(p); } catch { throw new NotGitHub("not a note"); }
  if (head.alg !== "RS256" || !head.kid) throw new NotGitHub("wrong kind of note");
  const r = await fetch(`${issuer()}/.well-known/jwks`, { cache: "no-store", signal: AbortSignal.timeout(8000) });
  const jwk = ((await r.json()) as { keys: (webcrypto.JsonWebKey & { kid: string })[] }).keys.find((k) => k.kid === head.kid);
  if (!jwk || !verify("RSA-SHA256", Buffer.from(`${h}.${p}`), createPublicKey({ key: jwk, format: "jwk" }), Buffer.from(s, "base64url"))) throw new NotGitHub("bad signature");
  const now = Date.now() / 1000;
  if (c.iss !== issuer() || c.aud !== AUDIENCE || !(Number(c.exp) > now - 30) || !(Number(c.nbf ?? 0) < now + 60)) throw new NotGitHub("out of date, or meant for someone else");
  // The files go where the job runs, so a public repository is refused even if it's the right one.
  if (!repository() || String(c.repository_id) !== repository() || c.repository_visibility !== "private" || c.ref !== "refs/heads/main"
    || !String(c.workflow_ref).startsWith(`${c.repository}/.github/workflows/backup.yml@`)) throw new NotGitHub("not the backup job");
}
