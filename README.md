# Loadsketch

Design a system, run traffic through it, and see where it breaks.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/demo-dark.gif">
  <img src="docs/images/demo-light.gif" alt="A URL shortener runs until a traffic spike fills its PostgreSQL. Read copies are added, and everything keeps up.">
</picture>

<p align="center"><sub>A URL shortener gets three times its traffic. PostgreSQL runs out of room, and two read copies fix it.</sub></p>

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

## See it

<table>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/design-dark.png">
        <img src="docs/images/design-light.png" alt="The design of an AI assistant with Next.js, Claude, Qdrant and PostgreSQL.">
      </picture>
      <br><b>Design with real parts</b><br>An AI assistant, with the settings of Claude open.
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/run-dark.png">
        <img src="docs/images/run-light.png" alt="Video streaming during a traffic spike. The results say that Catalog API runs out of room at 1:01.">
      </picture>
      <br><b>See what breaks first</b><br>Video streaming during a spike.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/fix-dark.png">
        <img src="docs/images/fix-light.png" alt="Three ways to fix the full database of a social feed.">
      </picture>
      <br><b>See which ways out are enough</b><br>A social feed whose posts database is full.
    </td>
    <td width="50%" valign="top">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/images/limit-dark.png">
        <img src="docs/images/limit-light.png" alt="A chat app handles up to 7.3K requests a second. A list says what runs out first.">
      </picture>
      <br><b>Find the limit</b><br>A chat app, and what runs out after that.
    </td>
  </tr>
</table>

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
follows every request by itself. If you didn't change the engine, leave that part out with
`pnpm test --exclude "src/lib/simulation/reference/**"`.

The browser tests all run in Chromium. What can differ between browsers, like copying,
dragging and downloading, also runs in Firefox and WebKit, which GitHub does for you.
They create accounts, so give them an empty database of their own:

```bash
pnpm exec playwright install chromium
E2E_DATABASE_URL=postgres://user:password@localhost:5432/loadsketch_tests pnpm test:browser --project=chromium
```

## How it is built

Next.js, React, TypeScript, Tailwind CSS, React Flow, Zustand, Drizzle, PostgreSQL
and Better Auth. The simulation in `src/lib/simulation` is plain TypeScript without
React or network access, and gives the same answer every time. How the folders fit
together is in [docs/adr/0001-feature-structure.md](docs/adr/0001-feature-structure.md).

## Contributing

Reports, questions and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) says how to
set it up, where things are and what to keep in mind.

## License

[MIT](LICENSE). Logos belong to their owners.
