@AGENTS.md

# Surgescape

Design a system on a canvas, run traffic through it, and see where it breaks.
Formerly Loadscape, Faultscape, then Loadsketch. For people learning system design and engineers planning real systems.
Next.js 16 (App Router), React 19, TypeScript, Tailwind v4, shadcn (Base UI),
React Flow, Zustand + zundo, Drizzle + Postgres, Better Auth, pnpm.

## Commands

- `pnpm dev`, `pnpm build`, `pnpm lint`
- `pnpm typecheck`, `pnpm test`

## Structure

- `src/app` holds routes only. `src/features/<name>` holds the code behind them.
- `src/lib` is pure code, `src/components` is shared UI, `src/server` is data access.
- Imports go one way, enforced by ESLint. See docs/adr/0001-feature-structure.md.

## Rules

- Bottom-up order: engine -> stores -> server -> hooks -> UI. Ask before big structural changes.
- src/lib/simulation stays pure: no React, no I/O, deterministic, fully tested.
- Never show a number the engine did not compute. State modelling assumptions in the UI.
- Anyone can design and run without an account. An account is only for saving to the cloud.
- Every server query checks ownership. Treat all diagram input as untrusted and size-limited.
- Better Auth only for auth.
- Comments max 2 lines. Conventional commits, one per feature.

## UI

- Full redesign: new tokens in globals.css, documented in docs/design-system.md.
- UI direction, critique, audit, polish. emil-design-eng: motion and interaction.
- PRODUCT.md and DESIGN.md win if the skills disagree.
- Tailwind v4 canonical classes. Light and dark. Respect prefers-reduced-motion.

## Git

- Remote is SSH: git@github.com:knnedy/surgescape.git
- No Co-Authored-By, "Generated with Claude Code", Claude-Session or any AI attribution in commits.
