# HelioWriter

A mindmap + story-tracking tool for writers, built on the same solar-system
visual metaphor as its sibling project [Heliospheric](../Heliospheric): a
story's central theme is the star, characters and plots orbit it as planets,
minor characters/subplots orbit as moons, and loose notes sit as satellites.
Scale reflects importance, orbit distance reflects relevance to the theme.

## Tech stack

- Next.js (App Router)
- Supabase (Postgres + Auth + RLS), self-hosted via Docker
- [`HelioVerse`](../HelioVerse) — shared Three.js rendering engine
  and window shell, extracted from Heliospheric
- Tailwind CSS
- Vitest

## Setup

Quickest path: `./manage.sh start` brings up the Supabase Docker stack and the
Next.js dev server together (`stop`/`restart`/`status` also available). Manual
steps below if you want more control.

1. Install dependencies:

   ```bash
   npm install
   ```

2. Env vars are already in `.env.local` pointing at the local Supabase stack:

   ```
   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:8010
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   ```

3. Supabase stack lives at `~/supabase/helio-writer` (separate instance from
   Heliospheric's, on alternate ports to avoid conflicts):

   ```bash
   cd ~/supabase/helio-writer
   docker compose up -d
   ```

   Schema migration: `supabase/migrations/0001_init.sql` (idempotent, safe to
   replay). Apply directly against the db container:

   ```bash
   docker exec -i supabase-db psql -U postgres -d postgres < supabase/migrations/0001_init.sql
   ```

4. Start the app:

   ```bash
   npm run dev
   ```

   Open http://localhost:3010 (port set to avoid colliding with
   Heliospheric's dev server on 3000).

## Data model

- `stories`: one solar system per story (name, theme, status, color)
- `entities`: characters, plots, and notes orbiting a story's theme
  (`type`, `label`, `notes`, `tags`, `status`, `relevance`, `scale`, `color`,
  `parent_id`)
- `entity_edges`: generic labeled relationships between entities

Visual mapping: `character` → rocky planet, `plot` → gas-giant planet, either
becomes a moon when `parent_id` is set. `relevance` drives orbit distance
from the center; `scale` drives body size.

## Features

- **Onboarding**: an empty universe opens straight into a centered "What
  world do you want to create?" prompt; the story name auto-derives from the
  theme. A persistent "New story" control reopens the same prompt later.
- **Entity creation**: press `N` anywhere (or use the sidebar form) to open a
  centered entity-creation dialog; the story is pre-selected when there's
  only one.
- **Relationships**: connect entities manually via the sidebar form, or let
  them connect automatically — saving an entity's notes (on create *or* edit)
  scans the text for other entities' names already in the same story and
  auto-creates a `mentioned` edge for any match (substring match, not NLP).
- **Editing**: click "Open" on any entity (from the canvas context panel or
  radial menu, or the sidebar's edit pencil) to edit it in place. "Open" on
  the central theme opens a matching panel for the story itself — rename,
  rewrite the theme, recolor, change status — with an "Export as Markdown"
  button that downloads a beat-sheet/design-doc grouped by plot, character,
  and note, plus a relationships list.
- **Navigation**: a `/`-focused search bar (top-center) filters
  stories/entities live with arrow-key navigation and fly-to; hold `Tab` for
  a flat hierarchical overview of everything in the universe; a scrollable
  "Entities" list and breadcrumb trail are always available; an icon rail
  toggles the Mission Control / Atlas panels and opens Settings.
  Single-click selects and re-centers a body without changing zoom;
  double-click flies all the way in.
- **Settings**: orbit trail opacity, space background color, a render-distance
  LOD scale for busy stories, audio volume/mute, and a "pretty mode" toggle
  that adds selective bloom on the star so you can just sit back and look at
  it — all live-applied and remembered.
- **Visuals**: relationship lines render as muted "shipping lanes" that light
  up with an animated marching-ants dash and a floating label when an
  endpoint is selected; every body has a floating name label on a fixed-angle
  leader line; a single story's theme sits at the true center of the
  universe; a body's size gets a small nudge from how many things orbit it,
  on top of its manually-set importance.

## Scope (current phase)

Mindmap/tracking only: create a story, add/edit entities and relationships,
view them on the shared solar-system canvas, export a story as a Markdown
beat sheet. Deferred: prose/chapter editor, automated plot-gap detection,
comet/asteroid entity types, nested sub-systems, PDF export, round-trip
JSON import/export, LLM-assisted organizing.

## Testing

```bash
npm run lint
npm test
npm run build
```
