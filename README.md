# Asiiya

Asiiya is the tourism desk for trips in Egypt. The story of Asiiya is [docs/story.md](docs/story.md).

A traveler sets a budget, names the home, outbound, stay, and return stops in an itinerary, and prepares with a checklist. English is the source. Arabic, Kazakh, and Russian sit beside it. The name on every screen is Asiiya.

Sign-in uses `info@asya-holidays.com`. The password lives only in `.env.local`, which git ignores. Copy `.env.example` if that file is missing.

```bash
npm install
npm run dev
```

`npm run dev` starts the Asiiya backend on port 5175 and the desk on port 5174.

Open http://localhost:5174

## Search and sharing

`npm run build` writes the site to `dist/`, with `robots.txt` and `sitemap.xml`. Search and sharing links in that build point to `https://asya-holidays.com`. Set `ASIIYA_SITE_URL` when building for another address.

Each language has its own address, such as `/?lang=ar`. Page titles and descriptions live in `src/i18n/`, and the English defaults are repeated in `index.html`. Footer contact details, including an optional phone number, live in `src/contact.json`.

Estimated hosting and app store costs are in [docs/deployment-costs.md](docs/deployment-costs.md). The launch steps are in [docs/deployment-plan.md](docs/deployment-plan.md).

## Tests

```bash
npm test          # unit tests
npm run test:e2e  # browser tests with Playwright
```

The end-to-end tests in `e2e/` drive the real app and backend in Google Chrome on port 5199. Each run uses a temporary copy with its own test accounts and a fixed exchange rate, so your `data/` folder and `.env.local` stay untouched. Without Chrome, run `npx playwright install chromium`, then `E2E_CHANNEL=chromium npm run test:e2e`.

## Google and ChatGPT sign-in

Travelers can create their own account with Google or ChatGPT. These accounts are always travelers and stay separate from password accounts. Asiiya keeps only a keyed hash of the provider's account ID.

1. Register a web OAuth client with [Google Cloud](https://console.cloud.google.com/apis/credentials) or [OpenAI](https://developers.openai.com/siwc/request-client-id). OpenAI currently limits this to selected partners.
2. Add the callback `http://localhost:5174/api/auth/google/callback` or `http://localhost:5174/api/auth/chatgpt/callback`. When hosted, set `ASIIYA_ORIGIN` to the public HTTPS address and use it in the callbacks.
3. Put the client ID and secret in `.env.local`, using the names in `.env.example`. A ChatGPT public client needs only the ID.

Until then, the buttons show as unavailable.
