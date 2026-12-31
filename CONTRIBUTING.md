# Contributing

Thanks for looking at Loadsketch. Reports, questions and pull requests are all welcome.

## A result looks wrong

This is the most useful report there is. Open the results of the run, choose
**This looks wrong**, and say what you expected instead. Attach the design if you can share
it, because then the same run can be repeated.

For anything else, [open an issue](https://github.com/knnedy/loadsketch/issues). For
something that is a security problem, please don't write how to use it in public. Open an
issue that only asks for a way to get in touch.

## Before a larger change

Open an issue first and say what you have in mind. It saves you from building something that
doesn't fit. Small fixes can go straight to a pull request.

## Set it up

You need Node.js 24 or later, pnpm and a PostgreSQL database. The steps are in the
[README](README.md#run-it-locally). No keys are needed: emails are printed in the terminal
while developing.

Most of the app works at `/design` without an account.

## Where things are

| Folder | What is in it |
| --- | --- |
| `src/app` | Routes, and nothing else |
| `src/features` | What people see and do, one folder for each feature |
| `src/lib` | Plain code without React. The engine is in `src/lib/simulation` |
| `src/components` | Parts of the interface that several features share |
| `src/server` | Accounts, the database and its queries |
| `e2e` | Tests in real browsers |

Imports go one way, and lint stops the others. Why is in
[docs/adr/0001](docs/adr/0001-feature-structure.md), and the words we use for things are in
[GLOSSARY.md](GLOSSARY.md).

## What to keep in mind

- **The engine stays pure.** No React, no network, no clock and no chance: the same design
  gives the same run every time. A change to it needs a test.
- **Never show a number the engine didn't work out,** and say what it assumes.
- **Every query checks whose data it is,** and a design from outside is never trusted.
- **Running is optional,** and none of designing, running, exporting or sharing needs an account.
- **Looks:** colours, sizes and motion are in [docs/design-system.md](docs/design-system.md), and
  the reasons in [DESIGN.md](DESIGN.md). Check light and dark, a phone, and the keyboard.
- **Words:** plain and short. Say what a button does.

## Add a component or a template

Components are in `src/lib/catalog/components.ts`, and the numbers they start with in
`src/lib/simulation/profiles.ts`. If the maker publishes a limit, use it and link to where it
says so. [docs/adr/0003](docs/adr/0003-component-defaults.md) explains how the others are chosen.
`pnpm logos` copies new logos into the app.

Templates are in `src/lib/catalog/templates.ts`. A good one is a system people really build,
and has something to find out when it runs.

## Before you open a pull request

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

If you changed something people click on, run the
[browser tests](README.md#checks) too. GitHub runs all of it again.

- One change for each pull request, and say why it is needed.
- Show a picture when it changes how something looks.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org), like
  `fix(canvas): keep the label between the cards`.

By contributing you agree that your work is shared under the [MIT license](LICENSE).
