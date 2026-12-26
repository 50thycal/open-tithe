import { kept } from "./cached";
import type { Db } from "./db";
import { stateRows, states } from "./finds";
import { listIdeas } from "./ideas";
import { listQueue, showQueue } from "./queue";
import { leaders } from "./reports";
import { Say } from "./util";

const read = async (db: Db) => {
  const [queue, ideas, leads, looks] = await Promise.all([listQueue(db), listIdeas(db), leaders(db), stateRows(db)]);
  return { queue, ideas, leaders: leads, looks };
};
const lists = kept("lists", read);

/** The lists anyone can see, for a visitor who isn't signed in. Everything here comes from the kept copy. */
export const forVisitors: Record<string, (params: URLSearchParams) => Promise<unknown>> = {
  queue: async () => showQueue((await lists()).queue),
  "queue/item": async (p) => {
    const r = showQueue((await lists()).queue).requests.find((x) => x.id === p.get("id"));
    if (!r) throw new Say("That request isn't in the queue any more.", 404);
    return r;
  },
  leaders: async () => ({ leaders: (await lists()).leaders }),
  ideas: async () => (await lists()).ideas,
  lookups: async (p) => states((await lists()).looks, p.get("slug"), null),
};
