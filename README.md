# Loadsketch

Design a system, run traffic through it, and see where it breaks.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/run-dark.png">
  <img src="docs/images/run-light.png" alt="A web app during a traffic spike. The results say that PostgreSQL runs out of room at 1:06.">
</picture>

Loadsketch is for people learning system design and for engineers planning real
systems. You don't need an account to design, run or export. An account keeps your
designs and lets you share them with a link.

## What it does

- **Design:** put real parts like PostgreSQL, Kafka and Stripe on a canvas, link them,
  group them and write notes. Start from a finished design or an empty canvas.
- **Take it with you:** download or copy the picture in light or dark, with or without
  a background, or save it as a file to open again.
- **Run it:** send steady traffic, a spike, a surge or a ramp through it, at up to 20
  times the speed. The results lead with what broke first, when and why.
- **Break it and fix it:** take a component down, slow it down or lose one copy. Add
  copies, or let it scale by itself. Tune retries, timeouts, rate limits and circuit
  breakers, and compare with the run before.
- **Find its limit:** see how much traffic a design can take, and what would have to
  grow for it to keep up.
- **Share it:** anyone with the link can look around, run it and make a copy.

## How far to trust the numbers

The engine models average flow, not single requests, so times such as "slowest 1%"
are estimates. Components start with rounded defaults that you can change. The
reasoning is written down in [docs/adr](docs/adr), and the state of the project in
[docs/STATUS.md](docs/STATUS.md).

## Run it locally

You need Node.js 24 or later, pnpm and a PostgreSQL database.

```bash
pnpm install
cp .env.example .env   # then fill it in
pnpm exec drizzle-kit migrate
pnpm dev
```

Then open <http://localhost:3000>.

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

The browser tests design, run, export, share and save in Chromium, Firefox and WebKit.
They create accounts, so give them an empty database of their own:

```bash
pnpm exec playwright install
E2E_DATABASE_URL=postgres://user:password@localhost:5432/loadsketch_tests pnpm test:browser
```

## How it is built

Next.js, React, TypeScript, Tailwind CSS, React Flow, Zustand, Drizzle, PostgreSQL
and Better Auth. The simulation in `src/lib/simulation` is plain TypeScript without
React or network access, and gives the same answer every time. How the folders fit
together is in [docs/adr/0001-feature-structure.md](docs/adr/0001-feature-structure.md).

## License

[MIT](LICENSE). Logos belong to their owners.
