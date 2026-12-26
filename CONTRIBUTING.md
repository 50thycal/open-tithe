# How to help

OpenTithe is a free tool that anyone can use, copy or change. No permission is needed.

## Add or update a church

You don't need to know any code. Open https://opentithe.vercel.app, pick a church from the queue, copy its prompt into your own AI and send back the report it gives you. A volunteer reviewer checks it before it shows.

You can also add a file to `data/churches/` and open a pull request. Run `npm test` first; it checks every file against `schema/church-report.schema.json`.

## Fix a figure

Open a "Correction" issue with a link to a public source, or use the site's contact page. Churches can do the same, and their response is shown next to the figures.

## Change the code

1. `npm install`, then `npm run dev` to see it at http://localhost:3000.
2. `npm test` and `npm run build` before you open a pull request.
3. Say what someone using the site would notice. One change to a pull request.

The map, church pages and API work with no settings at all. The README lists the settings for the rest.

## Rules for figures

- Only churches are listed. No home addresses, no one person's pay, no names of missionaries.
- Every number has a link to where it came from. Estimates are labeled as estimates.
- Leave out sources whose own rules don't allow reading or reuse.
- Publish only facts, not verdicts.

## Never put in an issue or pull request

Passwords, keys, contact messages, or anyone's personal details. If you find a way to break into the site, or a leaked personal detail, use the contact page and don't post it here.
