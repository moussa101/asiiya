# Asiiya

Asiiya is the desk for ordinary trips, written as study work at Hof University of Applied Sciences. The documentation of Hof, the university, and the psychological side of the studies is [docs/hof.md](docs/hof.md). That note uses papers from Hof.

A traveler sets a budget, places home, outbound, stay, and return on a board, and asks for a reading. The parser reads the layout. English is the source. German, Kazakh, and Russian sit beside it. The name on every screen is Asiiya.

Sign-in uses `info@asya-holidays.com`. The password lives only in `.env.local`, which git ignores. Copy `.env.example` if that file is missing.

```bash
npm install
npm run dev
```

Open http://localhost:5174
