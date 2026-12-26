import { figuresFound, stage, type Stage } from "./metrics";
import type { ChurchReport } from "./types";

export interface Progress {
  churches: number;
  finished: number;
  /** Churches with a number for every figure, finished or not. */
  allFigures: number;
  byStage: Record<Stage, number>;
  figuresFound: number;
  figuresTotal: number;
}

/** Counts for the Progress page and home. */
export function progress(all: ChurchReport[]): Progress {
  const byStage: Record<Stage, number> = { not_started: 0, in_progress: 0, all_found: 0, complete: 0, verified: 0 };
  let found = 0;
  let total = 0;
  let full = 0;
  for (const r of all) {
    byStage[stage(r)]++;
    const f = figuresFound(r);
    found += f.found;
    total += f.total;
    if (f.found === f.total) full++;
  }
  return { churches: all.length, finished: byStage.complete + byStage.verified, allFigures: full, byStage, figuresFound: found, figuresTotal: total };
}
