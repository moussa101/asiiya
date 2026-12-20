# Asiiya system design

Asiiya is a simple desk for ordinary tourism. People from anywhere plan a trip, set a budget in EUR, and arrange the stops on a board. The board is read by the existing spatial parser. A model is not fitted during that read.

The name on every screen is Asiiya. The German pack uses that same name.

The Hof documentation, including the papers from Hof and the psychological side of the studies, is [hof.md](hof.md).

## Method

The build follows Dr. Peter Nürnberg's working method already used on pypalm. The Hof papers behind the board, the reading, and the psychological side of the studies are listed in [hof.md](hof.md).

- One vertical slice at a time.
- An acceptance check names what a person can observe.
- The parser stays a pure reading of one space.
- Roles for the slice: facilitator, developer, product owner.

This note is the sprint record. It does not add a process tool.

The product owner accepts a slice when the checks at the end of this note hold. The developer does not rewrite the parser to make a check pass.

## What stays put

The live read is `callPypalm({ op: 'parse' })` in `server/api.mjs`. That calls the JARVIS bridge helper and the existing adapter. The adapter still uses `analyze_space` (group, pile, stack, list).

No pypalm dependency, message schema, detector threshold, JARVIS policy rule, or npm package is removed. The desk password stays in gitignored `.env.local`.

## Software

Sign-in comes before onboarding. Onboarding comes before the board. That gate is the Savepoint pattern: a short first run, then the desk.

Pages, all carrying the name Asiiya:

| Page | Who | What they do |
| --- | --- | --- |
| Sign in | anyone | Enter the Asiiya account |
| Onboarding | traveler, once | Home country, language, budget band, consent |
| Dashboard | traveler | Trip, budget total, unassigned amount, last reading |
| Budget | traveler | Transport, stay, food, buffer |
| Survey | traveler | Month, party size, consent |
| My board | traveler | Rename and drag home, outbound, stay, return |
| Reading | traveler | The parser sentence for that board |
| Admin, users | admin | Add travelers, see roles and budget totals |
| Admin, corpus | admin | Count of consented rows |

The env account is the admin. Travelers are created by the admin. Passwords are hashed. The client never receives a password or a hash.

Each person has their own cards and their own budget. Two people do not see each other's boards.

Geolocation is asked in onboarding. Latitude and longitude are stored only after consent. A refusal still opens the desk. It stores no coordinates.

The budget is four integers. Their sum is the figure on the dashboard. Unassigned is the onboarding band minus that sum, when the band is larger. Changing a line does not move a card and does not call the parser.

## Machine learning

The spatial parser is the reader. It is used on each person's own board, at the centres they set.

Place, latitude, longitude, and language travel beside the cards. They are not painted into card colour. That is the same split as the media-eigen envelope.

A consented "Read the board" appends one training row: the space snapshot, the structures returned, and the geo envelope when it exists. Rows without consent are never written.

No fit runs inside the request. The artifact loader in `pypalm/src/pypalm/features/model.py` is unchanged and stays unused until a later offline job has enough consented rows. The live path does not set `model_path`.

## German pack

`src/i18n/en.ts` is the source. `src/i18n/de.json` is the pack. A control on every page switches the chrome. A download saves `asiiya-de.json` from that same pack. Strings that name the product stay Asiiya in both files.

## Store

JSON under `asya/data/`, gitignored.

- `users.json` — id, email, role, password hash, onboarded flag
- `boards.json` — one card list per user
- `budgets.json` — transport, stay, food, buffer, and the onboarding band
- `surveys.json` — month, party size, home country, consent, optional lat, lon, language
- `corpus.jsonl` — one consented parse record per line

## Acceptance checks

- A traveler who has not finished onboarding cannot open the board.
- A traveler who drags a stop sees the new centre after refresh, and the next read uses that centre.
- Two travelers do not see each other's cards or budgets.
- The four budget lines add up to the figure on the dashboard.
- A survey without consent stores no latitude and adds no corpus line.
- A consented read still returns the structure types the parser returns for that geometry.
- Switching to German changes the chrome. The wordmark stays Asiiya. The download is the same German pack.
- `npm test` in `asya` still passes. The pypalm scenario corpus is not edited.
- The parser credit and the Hof address already stamped by the adapter stay as they are.
