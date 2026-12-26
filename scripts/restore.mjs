// Puts a backup into an EMPTY database. It never touches one that already has accounts in it.
//   DATABASE_URL="postgres://..." node scripts/restore.mjs copy.otb
// It asks for the backup key, so the key doesn't end up in your command history.
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import pg from "pg";
import { TABLES, unlock } from "../lib/backupFile.ts";
import { SCHEMA } from "../lib/server/schema.ts";

const file = process.argv[2], url = process.env.DATABASE_URL;
if (!file || !url) { console.error("Use: DATABASE_URL=<an empty database> node scripts/restore.mjs <backup file>"); process.exit(1); }
let key = process.env.BACKUP_KEY;
if (!key) { const ask = createInterface({ input: process.stdin, output: process.stderr }); key = await ask.question("Backup key: "); ask.close(); }

let opened;
try { opened = unlock(readFileSync(file), key); } catch (e) { console.error(e.message); process.exit(1); }
const { tables } = opened.data;
const db = new pg.Client({ connectionString: url });
await db.connect();
try {
  await db.query("begin");
  await db.query(SCHEMA);
  for (const t of TABLES) if ((await db.query(`select 1 from ${t} limit 1`)).rows.length) throw new Error(`This database already has something in "${t}". Restore into a new, empty one.`);
  for (const t of TABLES) {
    await db.query(`insert into ${t} select * from json_populate_recordset(null::${t}, $1::json)`, [JSON.stringify(tables[t] ?? [])]);
    console.log(`${t}: ${(tables[t] ?? []).length}`);
  }
  await db.query("commit");
  console.log(`Restored the copy made ${opened.head.made}. Anything deleted from the site after that is back, so delete it again.`);
} catch (e) {
  await db.query("rollback");
  console.error(e.message);
  process.exitCode = 1;
}
await db.end();
