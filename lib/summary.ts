import { completeness, doneChecks, figuresFound, headline, missingRequired, stage, type Stage } from "./metrics";
import type { ChurchReport } from "./types";

export interface ChurchSummary {
  slug: string;
  name: string;
  city: string;
  region: string;
  country: string;
  denomination?: string;
  lat: number;
  lng: number;
  completeness: number;
  figures_found: number;
  figures_total: number;
  stage: Stage;
  missing_required: string[];
  checks_left: number;
  income: number | null;
  income_minimum: boolean;
  income_planned: boolean;
  income_giving_only: boolean;
  income_year: number | null;
  spending: number | null;
  spending_minimum: boolean;
  spending_planned: boolean;
  spending_year: number | null;
  given_share: number | null;
  last_updated: string;
}

export function summarize(r: ChurchReport): ChurchSummary {
  const h = headline(r);
  return {
    slug: r.slug,
    name: r.church.name,
    city: r.church.city,
    region: r.church.region,
    country: r.church.country,
    denomination: r.church.denomination,
    lat: r.church.location.lat,
    lng: r.church.location.lng,
    completeness: completeness(r),
    figures_found: figuresFound(r).found,
    figures_total: figuresFound(r).total,
    stage: stage(r),
    missing_required: missingRequired(r),
    checks_left: doneChecks(r).filter((c) => !c.pass).length,
    income: h.income,
    income_minimum: h.incomeIsMinimum || h.incomeIsGivingOnly,
    income_planned: h.incomeIsPlanned,
    income_giving_only: h.incomeIsGivingOnly,
    income_year: h.incomeYear,
    spending: h.totalSpend,
    spending_minimum: h.totalSpendIsMinimum,
    spending_planned: h.totalSpendIsPlanned,
    spending_year: h.totalSpendYear,
    given_share: h.givenShare,
    last_updated: r.last_updated,
  };
}

export const STAGE_COLOR: Record<Stage, string> = {
  not_started: "#b8463a",
  in_progress: "#d39a1c",
  all_found: "#71801a",
  complete: "#3d8a5f",
  verified: "#1f5c8f",
};
