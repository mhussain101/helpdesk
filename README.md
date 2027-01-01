# Helpdesk

One shared inbox for every email, form and chat your customers send. For support teams of 2–25 agents.

## Run it

```bash
npm install
npm run dev
```

Open http://localhost:3000. No database setup: locally the app runs Postgres inside Node (PGlite, data in `.data/`: the main database in `.data/main`, each data region's in `.data/region-eu` and `.data/region-uk`, each workspace's own database in `.data/workspaces`, or `.data/workspaces-uk` for the UK data region).
To use a real Postgres instead, copy `.env.example` to `.env.local` and set `DATABASE_URL`, `EU_DATABASE_URL` and `UK_DATABASE_URL`, on three different servers.

## Check it

```bash
npm run check      # lint, types, unit and integration tests; heavy on a 16 GB Mac, where CI runs the full set instead
npm run test:e2e   # real browser; heavy, so normally left to CI, which runs it on pull requests
```

## Docs

- [Roadmap](docs/ROADMAP.md): what's shipped and what's next
- [Requirements baseline](docs/requirements/baseline.md): the product rules
- [How we work](docs/HOW-WE-WORK.md): the daily flow with Claude
