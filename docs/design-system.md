# Design system

How the look is built. What goes where, and why, is in `DESIGN.md`. Colours live in
`src/app/globals.css`, once for light (`:root`) and once for dark (`.dark`).

## Colours

| Token | For |
| --- | --- |
| `--background`, `--canvas` | The tools, and the grey they surround |
| `--dot` | The dots, the same on the canvas and every page. Contrast with `--canvas` is 1.7 in light and 1.45 in dark: seen without zooming, never competing with a card. A test keeps it there |
| `--card`, `--raised`, `--well` | Cards and menus, buttons, and fields |
| `--foreground`, `--muted-foreground` | Text, and quieter text |
| `--field` | The edge of a field and of a switch that is off, 3 or more against what is around it |
| `--border`, `--line`, `--track` | Edges of things, links, and the rest of a slider |
| `--primary` | Actions, the selection and focus |
| `--answered` | Traffic in charts |
| `--deep`, `--deep-mark` | The ground that closes the home page, and the logo behind its words |
| `.deep-ground`, `.deep-card` | Petrol behind sign-in and on the account card, in `strands.css`. Lines on it use `stroke-opacity`, because `opacity` on each makes Chromium draw dark patches |
| `--mark`, `--mark-load` | The first card of the logo with its link, and the second card |
| `--ok`, `--warm`, `--hot` | Fine, waiting or nearly full, lost. For text and icons |
| `--warm-fill`, `--hot-fill` | The same, for lines and areas |
| `--ok-tint`, `--hot-tint` | The same, behind text |

- Amber and red only ever mean trouble, and always come with words.
- A card that loses requests has a red edge and `--hot-tint` behind it, one that is nearly full only
  an amber edge. One that is down is hollow with a dashed edge.
- `data-health="warm"` or `"hot"` sets `--health` and `--health-text`.
- Logos are in `src/lib/catalog/logos.json`, so no other site is asked for them. After
  changing an icon in `components.ts`, run `pnpm logos`. A logo in one dark colour takes
  the colour of the text on its tile, so it shows in dark too.
- `data-kind` sets the soft tint behind a logo. There are six kinds, in
  `src/lib/topology/kinds.ts`. None is red or amber.
- Notes and groups share ten colours, in `src/components/colours.css`. `data-paper` is a note
  and sets `--paper` and `--soft`, `data-area` is a group and sets `--area` and `--area-line`.
  `data-ink` is the text on either. A test reads that file and checks every text colour on
  every one in both themes: at least 5.5, and 4.5 for quieter text and what a run says there.
- The names shadcn components use (`--popover`, `--accent`, `--destructive`) point at the
  tokens above.
- `src/app/tokens.test.ts` checks that text has a contrast of at least 4.5 in both themes, and
  `colours.test.ts` that a card stands out on every group: at least 1.15.

## Type and shape

- Geist, with figures of equal width everywhere. JetBrains Mono only for code and links.
- These are the only text sizes, corners and shadows. Tailwind's others are switched off in
  `globals.css`, so a new one goes there, and a new text size in `cn` too.
- **Text:** `text-xs` (12px) for labels, `text-sm` (14px) for nearly everything, `text-base` (16px) for
  titles of windows, `text-xl` (20px) for figures and headings, `text-title` (28px) and
  `text-display` (36 to 48px) for the title of a page. `text-hero` is only for the home page.
- **On the canvas:** `text-tiny` (11px) and `text-name` (13px), because it is zoomed.
  Cards further away use `text-xl` and `text-sm`.
- **Corners:** `sm` 6px for small things, `md` 8px inside a button or a menu, `lg` 10px for buttons and
  fields, `xl` 16px for cards and panels, `2xl` 20px for groups and large pictures. `xs` is for marks.
- **Shadows:** `low` lies on the canvas, `high` floats or is being dragged, `knob` slides.
- Between two cards the label of a link wraps to the space there is, up to three lines. Pointing at
  the link shows all of it.
- Only things that float have a shadow: `.panel` gives them their surface.
- `--side` is the width of the settings.

## Motion

- `.press` for anything that can be pressed, `.pop` for what opens from a button.
- `--quick` (150ms) for what is pressed or opens, `--normal` (200ms) for what changes, `--slow` (400ms)
  for what arrives once. Easing out. Nothing opened with a key is animated.
- Both stop when the system asks for less motion, and so does the traffic on links.

## Shared parts

In `src/components`:

- `controls.tsx`: buttons, sections, choices and figures of the settings. `Choice` is for
  looks, `Options` is for an answer with consequences, which are then all in view
- `field.tsx`: a number with a slider, or − and + when it is a small count. A setting that
  can be off has a switch, and its number only shows while it is on
- `slider.tsx`, `tile.tsx`: a slider, a logo on its tint
- `brand.tsx`, `theme-button.tsx`: the logo that leads home, and the theme. The same drawing is
  in `src/app/icon.svg`, `favicon.ico` (for older browsers) and `apple-icon.png` (for phones)
- `window.tsx`: every window over a page. `Window` has the title and the way out, `Picture`
  shows the design it is about, and `Problem` says what went wrong and what to do
- `menu.tsx`, `dialog.ts`: menus, shortcut labels, and how a dialog looks
- `buttons.ts`: the button styles, as plain strings that server components can use too
- `diagram-preview.tsx`: a picture of a diagram. `names` is for the one large picture in
  a place, and `dots` is the canvas behind it
- `message-page.tsx`, `error-page.tsx`: the 404 and 500 screens. `numerals.tsx` draws the
  number, and `src/lib/numerals.ts` works out where its traffic gets to
- `canvas-loading.tsx`: a diagram that is still opening
- `scroll.tsx`: use this for anything that scrolls, never the browser's own bar

Card sizes are in `src/lib/topology/kinds.ts`, because layout and thumbnails need them too.
Rules for one area sit beside it: `canvas.css`, `run.css`, `workspace.css`.
