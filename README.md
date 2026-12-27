# Loadsketch

Design a system on a canvas, run traffic through it, and see where it breaks.

Loadsketch is for people learning system design and for engineers planning real
systems. It is under active development and not launched yet.

## What it does

- **Design:** place components on a canvas, connect them, group them and add notes.
- **Run:** send steady or changing traffic through the design at up to 100x speed.
- **Break it:** kill components, and tune retries, timeouts, rate limits and
  circuit breakers.
- **Understand:** read a run summary with the bottleneck, failures and latency.
- **Keep it:** autosave, snapshots, templates, read-only share links, and JSON or
  PNG export.

The engine models average flow, not individual requests, so latency percentiles
are estimates. See [docs/STATUS.md](docs/STATUS.md) for how it works and what is
missing.

## Run it locally

You need Node.js 24 or later, pnpm and a PostgreSQL database.

1. Install the packages:

   ```bash
   pnpm install
   ```

2. Create a `.env` file:

   ```bash
   DATABASE_URL=postgres://user:password@localhost:5432/your_database
   BETTER_AUTH_SECRET=a-long-random-string
   BASE_URL=http://localhost:3000
   ```

3. Create the tables and start the app:

   ```bash
   pnpm exec drizzle-kit migrate
   pnpm dev
   ```

Then open <http://localhost:3000/projects>.

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

## Built with

Next.js, React, TypeScript, Tailwind CSS, shadcn/ui, React Flow, Zustand, Drizzle,
PostgreSQL and Better Auth.
