# OpenTithe

**Where does church money go?** A free, open source tool that anyone can use and volunteers fill in: a crowd-sourced map of church finances built from public records. Anyone can point an AI (Claude, ChatGPT, any agent with web access) at a church; the AI follows one shared research protocol and returns a report where every figure carries its source and a clear label: public record, church's own report, estimate, or no public source.

Live site: https://opentithe.vercel.app

## How it works

1. **Find a church** on the map. Each one shows how complete its profile is and what's still missing.
2. **Point your AI at it.** Every church page has a ready prompt that links the AI to [`/agent.md`](protocol/AGENT_PROTOCOL.md) (the protocol) and lists the gaps.
3. **Submit the result.** The AI returns a JSON report. The `/submit` page checks it against the [schema](schema/church-report.schema.json) and sends it from a volunteer's account.
4. **Review.** A person checks sources and the privacy rules before anything shows on the site. An accepted report earns its sender points.
5. **Verify.** A second contributor runs the protocol independently. Matching results mark the church as Verified.
6. **The church responds.** Churches can respond or correct figures through the contact page or by email; responses are shown next to the figures.

## What the site shows

| Group | Fields |
| --- | --- |
| Money in | total income, tithes and offerings, other income |
| Given back | missions, direct aid, community programs, grants to local charities, (separately) money sent to the denomination |
| Spent inside | total spending, staff pay (total only), building and upkeep, stage/lights/cameras, building campaigns |
| What it owns | property value, parcels owned, other assets, debt |

The full list, with where-to-look hints, is in [`lib/fields.json`](lib/fields.json).

## Ground rules

- **Only churches are listed.** No personal details about staff, members or visitors; pay is recorded as a total only. No home addresses. Missionaries are never named or located.
- **Every number has a source.** Estimates show their method and a range. The one exception is a count from a contributor's own photo, which says so.
- **Photos are never shared.** The site doesn't accept, store or show them. A contributor's own AI may count equipment in a photo they took; only the count goes in the report.
- **Gaps are honest.** Most US churches aren't required to file Form 990, so "no public source" is common and isn't treated as wrongdoing.
- **Publish only facts, not verdicts.**
- **The church can always respond.**

## Data and API

Church reports live in [`data/churches/`](data/churches) as one JSON file per church, so the history of those figures is in git. Reports accepted on the site live in its database and show in the API next to them.

- `GET /api/churches` — all churches with completeness, stage and missing fields
- `GET /api/churches/{slug}` — one full report plus its done checks
- `GET /api/lookup/990?q=NAME&state=XX` or `?ein=` — Form 990 lookup via ProPublica Nonprofit Explorer
- `/agent.md` (protocol), `/sources.md` (where to look, by source type and state), `/schema/church-report.schema.json`, `/fields.json` — files agents read
- To change one of the eight house rules (what counts as a no, which year wins, where a foundation's money goes and so on), edit its numbered paragraph under "House rules" in `protocol/AGENT_PROTOCOL.md`. The other sections point to it by number

## Run it locally

```bash
npm install
npm run dev      # validates data, then starts Next.js on :3000
npm test         # validates every church file against the schema
```

## Run your own copy for free

Everything the site uses has a free plan or no price at all. Without the settings below the map, church pages and API still work; the rest stays switched off.

| Part | Setting | Free option |
| --- | --- | --- |
| Queue, accounts, points, ideas, contact | `DATABASE_URL` | any Postgres, for example Neon's free plan (tables create themselves) |
| Who checks reports | `data/reviewers.json` or `REVIEWERS` | each username with the time you gave it the role; only an account made before then has it, so a deleted name can't be taken over. In `REVIEWERS`, write `name@2027-01-31T18:00:00Z` |
| Email to and from churches | `MAIL_USER`, `MAIL_APP_PASSWORD` | a separate Gmail account with an app password; use one made only for the project |
| Takedowns | the review desk, under Manage, "Hide a church" | a hidden church leaves every page, count, public file and link preview, and can be shown again |
| Usernames | the review desk, under Manage, "People" | a reviewer can rename or remove an account and block a name; reports stay |
| Backup | the review desk, under Manage, "Backup" | a daily locked copy, kept 14 days with a **private** repository; see below |
| Church search | on by default, `CHURCH_SEARCH=off` to stop it | OpenStreetMap |

Never put any of these values in the repository.

### Backups

A reviewer presses "Set up backups" once and saves the key they're shown. From then on `.github/workflows/backup.yml` asks the site for a copy every day and keeps it as a GitHub artifact for 14 days. The copy is locked before it leaves the site, and only the saved key opens it: the site, GitHub and anyone else with the repository can't. There's no password to set up, because GitHub vouches for its own job and the site checks that. The site has to be deployed on Vercel from the same private repository. In a public repository the job does nothing. If the site isn't at the address in the workflow, set a repository variable named `SITE_URL`.

To restore, download a copy from the Actions page, make a new, empty database, then run:

```bash
DATABASE_URL="postgres://…the new one…" node scripts/restore.mjs copy.otb
```

It asks for the key, refuses a database that already has something in it, and puts everything back in one step. Then point the site's `DATABASE_URL` at the new database. Everyone has to sign in again. Anything deleted from the site after the copy was made is back, so delete it again.

## Contributing

Anyone can add a church, fix a figure or change the code. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Status

An experiment. Every figure is an estimate. The map lists real churches only. Three made-up reports that show the format are in `examples/`; they never show on the site.

## License

[MIT](LICENSE): use it, copy it, change it. Short quotes in the church files belong to whoever published them. Map data © OpenStreetMap contributors. Form 990 data from ProPublica Nonprofit Explorer.
