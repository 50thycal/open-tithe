// US states, DC and the territories: what the state fields offer and what the queue accepts.
export const STATES: Record<string, string> = { AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California", CO: "Colorado", CT: "Connecticut", DE: "Delaware", DC: "District of Columbia", FL: "Florida", GA: "Georgia", HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa", KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland", MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi", MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire", NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina", ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania", RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee", TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington", WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming", AS: "American Samoa", GU: "Guam", MP: "Northern Mariana Islands", PR: "Puerto Rico", VI: "United States Virgin Islands" };

const CODE = new Map(Object.entries(STATES).map(([code, name]) => [name, code]));
/** "Missouri" to "MO". Undefined for a place outside the list. */
export const stateCode = (name: unknown) => CODE.get(String(name));

const plain = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** States that fit what was typed, best first: its own two letters ("mo"), then the start of the name ("mis"), then a later word ("carolina"), then anywhere. */
export function findStates(typed: string): string[] {
  const t = plain(typed);
  const rank = ([code, name]: [string, string]) => {
    const n = name.toLowerCase();
    return code.toLowerCase() === t ? 0 : n.startsWith(t) ? 1 : n.includes(` ${t}`) ? 2 : n.includes(t) ? 3 : 4;
  };
  return Object.entries(STATES).map((s, i) => ({ code: s[0], i, r: t ? rank(s) : 1 })).filter((s) => s.r < 4).sort((a, b) => a.r - b.r || a.i - b.i).map((s) => s.code);
}

/** The one state that typed text means, or "". While someone is still typing (`exact`), only a full name or its two letters count. */
export function typedState(typed: string, exact = false): string {
  const t = plain(typed);
  if (!t) return "";
  const full = Object.entries(STATES).find(([code, name]) => code.toLowerCase() === t || name.toLowerCase() === t);
  if (full) return full[0];
  const fits = findStates(typed);
  return !exact && fits.length === 1 ? fits[0] : "";
}

/** By state, then city. */
export const byPlace = (a: { city: string; region: string }, b: { city: string; region: string }) =>
  (STATES[a.region] ?? a.region).localeCompare(STATES[b.region] ?? b.region) || a.city.localeCompare(b.city);
