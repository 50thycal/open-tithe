// A church hidden before the site is built must stay hidden in the build, and the build must still work.
import pg from "pg";
import { SCHEMA } from "../lib/server/schema.ts";

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
await db.query(SCHEMA);
await db.query("insert into hidden_churches (slug, note) values ('westside-family-church-lenexa-ks', 'Hidden before the build')");
await db.end();
