# Changelog

All notable changes to this project should be documented in this file.

The format follows Keep a Changelog principles and Semantic Versioning.

## [Unreleased]

### Added

- Next.js app scaffold with Supabase auth (sign-in/sign-up), self-hosted
  Docker Supabase stack (`~/supabase/helio-writer`, alternate ports to avoid
  colliding with Heliospheric's)
- `stories` / `entities` / `entity_edges` schema with owner-scoped RLS
- Story, entity, and relationship create/delete server actions
- `/app` wired to the shared `helioverse` canvas: stories render as the
  central theme (star), entities as characters/plots/notes orbiting it
- Centered "What world do you want to create?" onboarding prompt for empty
  universes, plus a persistent "New story" control
- `N`-hotkey centered entity-creation dialog (in addition to the sidebar form)
- Auto-relationship inference: an entity's notes are scanned for other
  entities' names at creation time and auto-linked with a `mentioned` edge
  (replaced by explicit wiki-links below)
- `/`-focused search bar with live filtering, arrow-key navigation, and
  fly-to
- Full scrollable entity list in the right panel, each entry a fly-to link
- `manage.sh` (`start`/`stop`/`restart`/`status`/`logs`) for the local dev
  stack, with logs/pid state kept in `.local/`
- Entity editing: `updateEntity` action, an edit dialog reusing the create
  form, and a retroactive mention scan on save (scan since removed, see
  wiki-links)
- A body's "Open" action (canvas context panel, radial menu) now opens that
  entity's edit form, or the story's edit panel for the central theme
- Story edit panel (`updateStory` action): rename, rewrite the central
  theme, recolor, and change status, opened from the star's "Open" action
- Export a story as a Markdown beat sheet/design doc (grouped by
  plot/character/note, relevance, orbiting-parent, tags, and a relationships
  list) from the story edit panel
- Migrated `middleware.ts` to `src/proxy.ts` per Next.js 16's rename
- Per-story star bloom intensity slider on the story edit panel
  (`stories.bloom_intensity`, migration 0002)
- Obsidian-style markdown notes: `stories.notes` (migration 0003), a
  CodeMirror live-preview editor for entity and story notes, `[[wiki-link]]`
  autocomplete, and a backlinks list on each entity
- Wiki-link syncing: on save, a note's `[[links]]` are diffed against the
  entity's `linked` edges (reserved label) so edges are added and removed
  with the text. Replaces the substring mention scanner outright; its old
  `mentioned` edges are left in place as ordinary manual edges
- Entity workspace: a faux-fullscreen three-pane editor (nav tree, markdown
  editor, properties/relationships) opened from either dialog's expand
  button, with in-workspace wiki-link navigation and an unsaved-changes guard
- Markdown formatting toolbar (bold, italic, H1–H3, bullet, numbered, quote,
  link, wiki-link) on every notes editor
- Character entities get Notes / Beat Sheet / Character Data tabs in the
  workspace; `entities.character_sheet` (migration 0004) is seeded with
  Role / Motivation / Arc / Voice headings for new characters and is left
  untouched by saves from forms that don't post it
- Read-only Beat Sheet view ordering the story's plot entities along their
  `leads into` edge chain, falling back to creation order whenever the chain
  is not a single unambiguous path
- Markdown export now includes story notes/color/bloom and each entity's
  scale, color, and character sheet
- Playwright as a dev dependency for manual headless-browser checks (no
  Playwright tests are committed)

### Fixed

- Fly-to links (`focusHref`) were missing the `root:`/`node:` tier prefix
  `helioverse` expects, so they silently did nothing
- A single story's theme was offset from true world center (multi-root ring
  layout applied even with just one root) — fixed upstream in `helioverse`
- Next.js's dev-mode indicator defaulted to the same bottom-left corner as
  the canvas's own breadcrumb control; moved the indicator to bottom-right
- Tailwind's content scanner doesn't traverse into node_modules (or follow
  the symlinked local `helioverse` package there), so its component classes
  were being purged entirely; added an explicit `@source` pointing at the
  sibling repo
- Turbopack fails to resolve local `file:` dependencies through their
  node_modules symlink; switched dev/build to webpack (`--webpack`) instead
- The edit-entity form's Story/Type/Name/Notes/Tags fields relied on
  placeholder text for labeling, which disappears once a field has a value
  — added persistent labels to match the rest of the form
- The "Open" action passed `helioverse`'s namespaced `entity:<uuid>` body id
  straight into the edit-entity lookup (which is keyed by the bare uuid),
  so it silently fell through to "new entity" instead of editing
- Workspace right panel rows bled past the viewport (`min-w-0`), long note
  lines scrolled horizontally instead of wrapping, and both the entity and
  story property panels stretched past their content (`self-start` +
  `max-h-full`)
- Wiki-link clicks inside the Beat Sheet bypassed the unsaved-changes guard;
  read-only beat editors contributed hidden inputs to the character's save
  form
- Migration 0004 was the only non-idempotent migration (bare `add column`);
  now `add column if not exists` like the others

### Changed

- README setup now lists all four migrations and the "build HelioVerse
  first" prerequisite (its `dist/` is gitignored)

## [0.1.0] - 2026-07-22

### Added

- Initial project scaffold, forked in spirit from Heliospheric
