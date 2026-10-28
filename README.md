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

1. Build HelioVerse first. It is consumed as `file:../HelioVerse` and its
   `dist/` is gitignored, so a fresh two-repo checkout has nothing to import
   until you run:

   ```bash
   (cd ../HelioVerse && npm install && npm run build)
   ```

2. Install dependencies:

   ```bash
   npm install
   ```

3. Env vars are already in `.env.local` pointing at the local Supabase stack:

   ```
   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:8010
   NEXT_PUBLIC_SUPABASE_ANON_KEY=...
   ```

4. Supabase stack lives at `~/supabase/helio-writer` (separate instance from
   Heliospheric's, on alternate ports to avoid conflicts):

   ```bash
   cd ~/supabase/helio-writer
   docker compose up -d
   ```

   Schema migrations live in `supabase/migrations/` and are all idempotent
   (safe to replay); there is no migration ledger, so just apply them in
   order against the db container:

   ```bash
   for f in supabase/migrations/*.sql; do
     docker exec -i supabase-db psql -U postgres -d postgres < "$f"
   done
   ```

   - `0001_init.sql` — stories / entities / entity_edges, RLS, triggers
   - `0002_story_bloom_intensity.sql` — `stories.bloom_intensity`
   - `0003_story_notes.sql` — `stories.notes`
   - `0004_entity_character_sheet.sql` — `entities.character_sheet`

5. Start the app:

   ```bash
   npm run dev
   ```

   Open http://localhost:3010 (port set to avoid colliding with
   Heliospheric's dev server on 3000).

## Data model

- `stories`: one solar system per story (name, theme, status, color,
  `bloom_intensity`, and a markdown `notes` body)
- `entities`: characters, plots, and notes orbiting a story's theme
  (`type`, `label`, `notes`, `tags`, `status`, `relevance`, `scale`, `color`,
  `parent_id`, and a markdown `character_sheet` used by character entities)
- `entity_edges`: generic labeled relationships between entities. The label
  `linked` is reserved for edges synced from `[[wiki-links]]`; `leads into`
  between plot entities is what the Beat Sheet view orders by.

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
- **Notes are markdown**: entity and story notes are edited in a CodeMirror
  live-preview editor (raw markdown on the active line, styled headers /
  bold / italic / wiki-links everywhere else) with a formatting toolbar
  (bold, italic, H1–H3, bullet, numbered, quote, link, wiki-link).
- **Relationships**: connect entities manually via the sidebar form, or by
  writing `[[Entity Name]]` in a note. Wiki-links autocomplete against the
  story's entities; on save the note's links are diffed against the
  entity's existing `linked` edges, so adding or removing a link adds or
  removes the edge. Matching is case-insensitive on the label; links to
  names that don't exist render as broken, not as new entities. Each entity
  shows a backlinks list. (The older substring "mention" scanner is gone;
  any `mentioned` edges it created are left as ordinary manual edges.)
- **Editing**: click "Open" on any entity (from the canvas context panel or
  radial menu, or the sidebar's edit pencil) to edit it in a compact dialog.
  "Open" on the central theme opens a matching panel for the story itself —
  rename, rewrite the theme, recolor, change status, star bloom intensity,
  story notes — with an "Export as Markdown" button that downloads a
  beat-sheet/design-doc: story notes, then entities grouped by plot,
  character, and note (status/relevance/scale/color/tags, notes, character
  sheet), plus a relationships list.
- **Workspace**: the expand button on either dialog opens a faux-fullscreen
  three-pane editor — nav tree of the current story on the left, the
  markdown editor centre-stage, properties and relationships on the right.
  Wiki-link clicks navigate within the workspace; switching entities or
  collapsing with unsaved note edits asks first. Character entities get
  three tabs: **Notes**, a read-only **Beat Sheet** (the story's plot
  entities, ordered along their `leads into` chain when it is a single
  clean chain, creation order otherwise), and **Character Data** (a
  markdown sheet seeded with Role / Motivation / Arc / Voice headings for
  new characters).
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
view them on the shared solar-system canvas, write markdown notes with
wiki-links, export a story as a Markdown beat sheet. Deferred: prose/chapter
editor, settings menu consolidation, automated plot-gap detection,
comet/asteroid entity types, nested sub-systems, PDF export, round-trip
JSON import/export, LLM-assisted organizing.

## Testing

```bash
npm run lint
npm test
npm run build
```
