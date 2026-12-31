# Design

The rules both apps and the website are built on. Change a rule here first, then the code.

## Colors

Walnut for the desk, paper for the page, brass for the one thing to press.

| | Desktop token | Value |
|---|---|---|
| Walnut | `--bg` `--panel` `--panel-2` `--raised` | `#171513` `#1f1c19` `#282420` `#302b26` |
| Lines | `--line` `--line-strong` | `#352f29` `#4a4239` |
| Words on walnut | `--text` `--muted` `--faint` | `#f1ece3` `#a99d8d` `#7d7365` |
| Paper | `--paper` `--ink` `--paper-muted` | `#f4ecd8` `#2b2416` `#7a6d58` |
| Brass | `--accent` `--accent-ink` | `#c4842d` `#1c140a` |
| Trouble | `--danger` `--warn` | `#e0715f` `#e0a43a` |

- These are the defaults (*Ember*). Writers choose their own theme, accent and page, so use the token, never its value. Themes are in `src/model/deskThemes.ts`, and the phone turns them into its own tokens in `mobile/src/look.ts`.
- Light themes change the desk. The page keeps the color the writer chose for it.
- Brass marks the main action, the open tab and focus. One main button to a view.
- Words need a contrast of 4.5 with what is behind them. `--faint` is for decoration, not for words that matter.
- The website has its own names for the same colors, at the top of `website/style.css`, and adds wood for buttons: `#4b3120`, edged `#6d4a31`.

### Scene status

One palette, `STATUS_HEX` in `src/model/scenes.ts`. Both apps import it. Never write these out again.

| Idea | Drafted | Revised | Done |
|---|---|---|---|
| `#94897a` | `#c9a227` | `#3d7cc9` | `#4f9a5a` |

A status is always named in words too, never by color alone.

## Shape

- **Colored edges are part of the design.** A thick left edge says what a card belongs to: its status, tag, plotline or kind of finding. Keep them, and don't use one as decoration.
- **Corners are concentric.** A box inside a rounded box gets `max(4px, outer - padding)`. On the desktop, start from `--radius` (10px) and `--radius-lg` (14px).
- The website is nearly square: 2px corners, and brass corner marks around screenshots.
- On the phone, anything to tap is at least 44px high. One sheet is open at a time: a sheet that leads to another makes way for it.

## Type

- The app's own words are in the sans, and the writer's words are in the serif. The website's headings and wordmark are Newsreader, and its text is Inter.
- Numbers that change while you watch (words, pages, timers) get `font-variant-numeric: tabular-nums`.

## Icons

Drawn by hand, with no icon package. A new one may be copied from [Lucide](https://lucide.dev) instead (ISC, and MIT for the ones from Feather): keep its notice, and add it to the credits with the first one used. All share a 24px grid, `currentColor` strokes, round ends, no fill. The stroke is 1.75 on the desktop (`src/components/Icons.tsx`) and 1.8 on the phone (`mobile/src/Icon.tsx`). A button with only an icon needs an `aria-label`.

## Movement

Dragged things push the others aside to show where they will land. No indicator lines. Motion stops under `prefers-reduced-motion`.

## Words

Write for a novelist, not a programmer.

- Say it once. If the label, layout or empty state already says it, leave the hint out.
- A hint is one short sentence, only for what can't be guessed or could lose work.
- Name the thing the writer sees: *chapter*, *page*, *folder*. Not *file path*, *sync* or *metadata*.
- An error says what happened and what to do next.
- No sales talk, and nothing on the website that the app can't do. What isn't released yet is marked *(coming soon)* with `data-after`.

## Before merging

1. Take screenshots of every changed screen in a dark theme and a light one (*Ember* and *Daylight*), and look at them.
2. On the phone, at 390px wide, with the page in *Paper* and *Dark*. For the website, 390, 768 and 1300px.
3. Check for clipped words, sideways scrolling, a missing focus outline, and text that says something twice.
