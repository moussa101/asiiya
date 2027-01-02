# Asiiya system design

Asiiya is a simple desk for tourism in Egypt. Travelers plan a trip in Egypt, set a budget in EGP or EUR, and keep the stops in an itinerary.

The name on every screen is Asiiya. The tourism story is [story.md](story.md).

## Method

- One vertical slice at a time.
- An acceptance check names what a person can observe.
- Roles for the slice: facilitator, developer, product owner.

The product owner accepts a slice when the checks at the end of this note hold.

## What stays put

The Asiiya backend in `server/backend.mjs` serves `/api`. Vite on port 5174 sends those requests to the backend on port 5175.

The desk password stays in gitignored `.env.local`.

## Software

Sign-in comes before onboarding. Onboarding comes before the itinerary.

| Page | Who | What they do |
| --- | --- | --- |
| Sign in | anyone | Enter the Asiiya account |
| Onboarding | traveler, once | Nationality, home country, language, budget band |
| Story | traveler | The tourism story of Asiiya |
| Dashboard | traveler | Trip planner, destination ideas, trip, budget total, unassigned amount, link to follow-ups |
| Budget | traveler | Transport, stay, food, buffer, currency (EUR or EGP) |
| Trip details | traveler | Nationality, month, party size |
| Itinerary | traveler | Name the home, outbound, stay, and return stops |
| Follow-ups | traveler | Open trip steps, preparation checklist, feedback after the trip |
| Admin, users | admin | Add travelers, see roles, nationality and budget totals |

The env account is the admin. Travelers are created by the admin or sign up with Google or ChatGPT (`server/oauth.mjs`). Passwords are hashed. The client never receives a password or a hash.

Each person has their own itinerary and their own budget. Two people do not see each other's trips.

The budget is four integers. Their sum is the figure on the dashboard. Unassigned is the onboarding band minus that sum, when the band is larger.

Each budget is kept in EUR or EGP. Switching converts the amounts with the daily rate from ExchangeRate-API (`server/rates.mjs`), cached for six hours. Without a recent rate, a filled budget keeps its currency.

## Languages

`src/i18n/en.ts` is the source, with Arabic, Kazakh, and Russian packs beside it. A control on every page switches the language. Strings that name the product stay Asiiya in every file.

## Store

JSON under `asya/data/`, gitignored.

- `users.json` — id, keyed email hash, role, password hash, onboarded flag, nationality. Sign-in uses this shared file to find the right database.
- `nationalities/<CODE>.json` — one database per nationality, named by ISO country code. Accounts without one use `unassigned.json`. Changing nationality moves the trip.
- `backup-before-split/` — the shared files from before the split

Each nationality database holds:

- `boards` — one list of stops (id and label) per user
- `budgets` — transport, stay, food, buffer, the onboarding band, and the currency
- `surveys` — month, party size, home country, language
- `followups` — checked preparation steps and trip feedback per user

## Acceptance checks

- A traveler who has not finished onboarding cannot open the itinerary.
- A traveler who renames and saves a stop sees the new name after signing in again.
- Two travelers do not see each other's stops or budgets.
- The four budget lines add up to the figure on the dashboard.
- Onboarding stores only the nationality, home country, language, and budget band.
- A traveler's trip is kept only in the database for their nationality.
- Switching to Arabic changes the interface. The wordmark stays Asiiya.
- `npm test` in `asya` still passes.
