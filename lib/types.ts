import type { PeopleFind } from "./lookups";

export type Status = "sourced" | "self_reported" | "estimated" | "no_public_source" | "held_centrally" | "blocked" | "missing";

export interface Source {
  type: string;
  /** Left out only when no_link says why. */
  url?: string;
  no_link?: string;
  title?: string;
  accessed: string;
  quote?: string;
  archive_url?: string;
}

export interface FieldValue {
  status: Status;
  value?: number | null;
  low?: number;
  high?: number;
  year?: number;
  sources?: Source[];
  method?: string;
  note?: string;
  minimum?: boolean;
  planned?: boolean;
  own_photo?: boolean;
  blocked_url?: string;
}

export interface Campaign {
  name: string;
  goal: number;
  period?: string;
  parts?: { label: string; goal: number; purpose?: string }[];
  raised?: FieldValue;
  sources: Source[];
}

export interface Contribution {
  by: string;
  agent?: string;
  protocol_version?: string;
  kind: "research" | "verification" | "photo" | "correction" | "church_response";
  date: string;
  summary?: string;
  agrees?: boolean;
}

export interface ChurchReport {
  schema_version: "1.0";
  slug: string;
  demo?: boolean;
  church: {
    name: string;
    legal_name?: string;
    denomination?: string;
    street_address?: string;
    city: string;
    region: string;
    country: string;
    location: { lat: number; lng: number };
    website?: string;
    ein?: string;
    files_form_990?: "yes" | "no" | "unknown";
    attendance_estimate?: number;
  };
  fiscal_year: number;
  fields: Record<string, FieldValue>;
  photo_observations?: {
    url: string;
    area: string;
    taken: string;
    no_people: true;
    items: { item: string; count?: number; unit_price_low?: number; unit_price_high?: number; price_source?: string }[];
  }[];
  campaigns?: Campaign[];
  building_permits?: { sources: Source[]; note?: string; items: { address: string; permit: string; issued?: string | null; work: string; job_value?: number; main?: boolean }[] };
  manual_lookups?: { field: string; url: string; steps: string; why?: string; finds?: string; write_down?: string; minutes?: number }[];
  parent_body?: { name: string; ein?: string; relation: string; figures?: { label: string; value: number; year?: number; covers?: string; sources: Source[] }[] };
  /** Filled by the site from lookups people did by hand. Never taken from a sent-in report. */
  people_found?: PeopleFind[];
  search_log: { source_type: string; query: string; result: string; date: string; note?: string }[];
  church_response?: { status: "none" | "invited" | "responded"; summary?: string; url?: string; date?: string };
  contributions: Contribution[];
  last_updated: string;
}

export interface FieldDef {
  id: string;
  group: string;
  label: string;
  unit: "usd_per_year" | "usd" | "count";
  required: boolean;
  help: string;
  where: string;
}
