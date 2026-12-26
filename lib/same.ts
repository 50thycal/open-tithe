/** Text that is the same for two values that hold the same things, whatever order their keys are in. The database keeps its own order. */
export function canon(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(canon).join(",")}]`;
  if (v && typeof v === "object") return `{${Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => `${JSON.stringify(k)}:${canon(x)}`).join(",")}}`;
  return JSON.stringify(v ?? null);
}
export const same = (a: unknown, b: unknown) => canon(a) === canon(b);
