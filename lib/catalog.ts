import catalog from "./fields.json";
import type { FieldDef } from "./types";

export const GROUPS = catalog.groups as { id: string; label: string; blurb: string }[];
export const FIELDS = catalog.fields as FieldDef[];
export const FIELD_BY_ID: Record<string, FieldDef> = Object.fromEntries(FIELDS.map((f) => [f.id, f]));
export const REQUIRED = FIELDS.filter((f) => f.required);

export const STATUS_LABEL: Record<string, string> = {
  sourced: "Public record",
  self_reported: "Church's own report",
  estimated: "Estimate",
  no_public_source: "No public source",
  held_centrally: "Held by parent body",
  blocked: "Source not open yet",
  missing: "Not found yet",
};

export const STATUS_HELP: Record<string, string> = {
  sourced: "Taken from an official third-party record, such as a Form 990 or the county assessor.",
  self_reported: "Taken from something the church published itself, such as an annual report or its website.",
  estimated: "Worked out by a contributor. The method is shown so anyone can check or improve it.",
  no_public_source: "Contributors searched every source the protocol lists and no public figure exists. Most US churches are not required to publish this, so this is common and not a sign of wrongdoing.",
  held_centrally: "This church keeps no books of its own for this: a diocese, headquarters or holding corporation holds the money or the land. The note says which body. Its own totals are shown separately, never as this church's figure.",
  blocked: "A source that may have this figure exists, but it isn't used yet: the AI couldn't open it, the site's rules keep AI readers out, or its rules on republishing are unclear. The note says which. Another run or a person may be able to finish it.",
  missing: "Nobody has researched this yet. Point your AI here to fill it.",
};

export const SOURCE_LABEL: Record<string, string> = {
  irs_form_990: "IRS Form 990",
  propublica: "ProPublica Nonprofit Explorer",
  candid: "Candid / GuideStar",
  ecfa: "ECFA",
  ministrywatch: "MinistryWatch",
  county_assessor: "County assessor",
  county_recorder: "County recorder",
  church_website: "Church website",
  church_annual_report: "Church annual report",
  church_budget: "Church budget",
  denomination_report: "Denomination report",
  state_filing: "State filing",
  cra_charity_return: "CRA charity return (Canada)",
  building_permit: "Building permit",
  news: "News",
  integrator_case_study: "AV installer case study",
  job_posting: "Job posting",
  faa_registry: "FAA registry",
  photo_observation: "Visit photos",
  other: "Other",
};
