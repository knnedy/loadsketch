# 1. Organise code by feature, outside the route folders

- **Status:** accepted
- **Date:** 2026-12-24

## Context

Most of the app grew inside `src/app/projects/[id]`. The share page, the canvas
nodes, the project previews and the database schema all imported from that route
folder. Guest mode and a runnable landing page demo need the canvas and engine
too, and neither belongs to that route.

The diagram store and its slices also imported each other in a loop, because the
diagram types were declared inside the store.

## Decision

- `src/app` holds routes only: pages, layouts and not-found files.
- `src/features` holds everything a user can see or do, one folder per feature.
- `src/lib` holds pure code. The engine stays in `src/lib/simulation`.
- `src/components` holds UI that is not tied to a feature.
- `src/server` holds auth, the database and ownership-checked queries.

A feature may import only from those listed under it, plus `components`, `lib`
and `server`:

- `workspace` and `share`: `canvas`, `run`, `diagram`. `workspace` also uses
  `projects` and `auth`.
- `canvas`: `run`, `diagram`
- `run`: `diagram`
- `projects`: `auth`
- `design`: `canvas`, `diagram`. It previews the new workspace and goes once the app
  has moved to it.
- `diagram` and `auth`: no other feature

`lib` never imports from a feature. ESLint enforces these rules.

## Consequences

- The canvas and engine can be used from any route.
- Imports show which way a dependency points, and a wrong one fails lint.
- Adding a feature means adding its folder to the ESLint rules.
