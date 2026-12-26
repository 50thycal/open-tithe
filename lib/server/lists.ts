import { kept } from "./cached";
import type { Db } from "./db";
import { stateRows, states } from "./finds";
import { listIdeas } from "./ideas";
import { listPast, listQueue, past, showQueue } from "./queue";
import { leaders } from "./reports";

const read = async (db: Db) => {
  const [queue, gone, ideas, leads, looks] = await Promise.all([listQueue(db), listPast(db), listIdeas(db), leaders(db), stateRows(db)]);
  return { queue, gone, ideas, leaders: leads, looks };
};
const lists = kept("lists", read);

/** The lists anyone can see, for a visitor who isn't signed in. Everything here comes from the kept copy. */
export const forVisitors: Record<string, (params: URLSearchParams) => Promise<unknown>> = {
  queue: async () => showQueue((await lists()).queue),
  "queue/item": async (p) => {
    const l = await lists(), id = p.get("id");
    return showQueue(l.queue).requests.find((x) => x.id === id) ?? past(l.gone.find((x) => x.id === id));
  },
  leaders: async () => ({ leaders: (await lists()).leaders }),
  ideas: async () => (await lists()).ideas,
  lookups: async (p) => states((await lists()).looks, p.get("slug"), null),
};
