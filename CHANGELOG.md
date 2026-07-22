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
- `/`-focused search bar with live filtering, arrow-key navigation, and
  fly-to
- Full scrollable entity list in the right panel, each entry a fly-to link
- `manage.sh` (`start`/`stop`/`restart`/`status`) for the local dev stack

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

## [0.1.0] - 2026-07-22

### Added

- Initial project scaffold, forked in spirit from Heliospheric
