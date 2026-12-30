# Loadsketch

Design a system, run traffic through it, and see where it breaks.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/run-dark.png">
  <img src="docs/images/run-light.png" alt="A web app during a traffic spike. The results say that PostgreSQL runs out of room at 1:06.">
</picture>

Loadsketch is for people learning system design and for engineers planning real
systems. You don't need an account to design, run, export or share. With one, your
designs are kept on the server, with earlier versions and templates of your own.

## What it does

- **Design:** put real parts like PostgreSQL, Kafka and Stripe on a canvas, link them,
  group them and write notes. Start from one of 12 finished designs or an empty canvas.
- **Run it:** send steady traffic, a spike, a surge or a ramp through it, and drag the
  traffic up and down. The results lead with what broke first, when and why.
- **Break it:** take a component down, slow it down or lose one copy.
- **Fix it:** see which ways out are enough and which aren't, and why. Add copies, or let
  it scale by itself. Tune retries, timeouts, rate limits and circuit breakers, and
  compare with the run before.
- **Find its limit:** see how much traffic a design can take, and what would have to
  grow for it to keep up.
- **See where the time goes:** the steps a request takes, which one is slowest, and whether it works or waits.
- **Put two designs side by side:** a run tests one at a time, or both together.
- **Share it:** anyone with the link can look around, run it and make a copy. Without an
  account the whole design is in the link, and nothing is stored on a server.
- **Take it with you:** download or copy the picture in light or dark, with or without
  a background, or save it as a file to open again.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/fix-dark.png">
  <img src="docs/images/fix-light.png" alt="Three ways to fix a full PostgreSQL. Only a bigger machine is enough, because most of what it gets is writing.">
</picture>

## How far to trust the numbers

The engine models average flow, not single requests, so times such as "slowest 1%"
are estimates. Components start with rounded defaults that you can change. The app
says how its numbers are made on its `/numbers` page. The reasoning is written down in
[docs/adr](docs/adr), and the state of the project in [docs/STATUS.md](docs/STATUS.md).

If a result looks wrong, "This looks wrong" in the results opens an issue here. Your
design only goes along when you attach it.

## Run it locally

You need Node.js 24 or later, pnpm and a PostgreSQL database.

```bash
pnpm install
cp .env.example .env   # then fill it in
pnpm exec drizzle-kit migrate
pnpm dev
```

Then open <http://localhost:3000>.

Emails and "Continue with Google" need keys of their own, and everything else works
without them. While developing, emails are printed in the terminal instead.

## Checks

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

The tests take a few minutes, because they compare the engine with a second one that
follows every request by itself.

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
