# Markdown note editor (Obsidian-style, notes-first)

## Context

HelioWriter is a mindmap story writer rendered on the shared HelioVerse
solar-system canvas: stories are stars, entities (characters/plots/notes)
orbit them as planets, and `entity_edges` hold relationships between them.
Editing today happens through a plain `<textarea name="notes">` in the
create/edit entity dialog, and mentions between entities are auto-detected
by substring-matching entity labels inside that text (`inferMentionedIds` /
`linkMentions` in `src/app/app/actions.ts`), inserting `"mentioned"`-labeled
edges that are never removed once created.

The goal is to make HelioWriter's note-taking feel like a 3D-universe
version of Obsidian: entities (and stories) become real markdown notes,
linked to each other via explicit `[[Wiki Links]]` with autocomplete and a
backlinks list, edited in a live-preview surface (raw markdown on the
active line, styled everywhere else) rather than a toggle or split pane.

This spec covers **notes** (entity/story markdown bodies and their
linking). A separate long-form story-prose/manuscript writing surface is
explicitly out of scope and will get its own spec later.

## Non-goals

- No prose/chapter/manuscript editor.
- No dedicated full-screen editing view — the editor replaces the
  textarea inside the existing create/edit entity dialog and story edit
  overlay, same modal.
- No rich CommonMark decoration set beyond headers/bold/italic/wiki-links
  (no live-preview styling for lists, blockquotes, code blocks, tables,
  images — add later if it's actually missed).
- No disambiguation UI for duplicate entity labels within a story; a
  wiki-link to an ambiguous label resolves to the first match by id order.
- No migration of legacy `"mentioned"` edges; the substring-detection
  mechanism is removed outright, its old edges are left as-is (inert,
  same as any other manually-labeled edge going forward).

## Architecture

### New dependencies

`@uiw/react-codemirror`, `@codemirror/lang-markdown`, `@codemirror/view`,
`@codemirror/state`, `@codemirror/autocomplete`. All client-side.
CodeMirror 6 is the engine Obsidian itself is built on, and notes stay as
plain markdown text in the DB (no JSON doc model, no serialization layer),
which matches Obsidian's plain-`.md`-file philosophy and requires no
storage migration for the entity side.

### `src/components/markdown-note-editor.tsx` (new, HelioWriter-side)

A `"use client"` component wrapping CodeMirror. Lives in HelioWriter, not
the HelioVerse package, because it needs the app's entity-label list for
autocomplete/link resolution — this is app-specific behavior, not a
generic canvas concern.

```ts
type MarkdownNoteEditorProps = {
  name: string; // hidden input name, for form submission
  defaultValue: string;
  entityOptions: Array<{ id: string; label: string }>; // for autocomplete + link resolution, excludes self
  onNavigateToEntity?: (entityId: string) => void;
};
```

Internally holds the live text in React state, renders CodeMirror
uncontrolled-ish (value set once, changes read via `onUpdate`), and
mirrors the current text into a hidden `<input type="hidden" name={name}>`
so the existing `<form action={...}>` pattern (server actions reading
`FormData`) keeps working unchanged.

### Where it's used

- `src/components/create-entity-form.tsx` — replaces the plain
  `<textarea name="notes">` (used for both create and edit entity
  dialogs).
- `src/components/edit-story-overlay.tsx` — stories gain a `notes` field
  (new; currently stories only have `theme`, no separate note body).
  Migration: `supabase/migrations/0003_story_notes.sql`:
  `alter table public.stories add column if not exists notes text not null default ''`.

### Backlinks panel

A small read-only `<LinkedMentions>` component rendered under the editor
in both dialogs: entities/stories that `[[link]]` to *this* one. No new
query — `src/app/app/page.tsx` already loads all entities and
`entity_edges`; it just needs to pass the relevant filtered slice down as
a prop (edges where `target_id` = this entity and `label = "linked"`,
joined back to the source's label).

## Data flow: parsing & syncing wiki-links

Storage shape is unchanged: `notes` stays a plain text column on both
`entities` (already exists) and `stories` (new).

`inferMentionedIds` and `linkMentions` in `src/app/app/actions.ts` are
**removed** and replaced by a new pure function, `syncWikiLinks`:

```ts
function parseWikiLinks(notes: string): string[] {
  // matches only closed [[Label]] references
  const matches = [...notes.matchAll(/\[\[([^\]]+)\]\]/g)];
  return matches.map((m) => m[1].trim());
}

async function syncWikiLinks(
  supabase: SupabaseClient,
  sourceId: string,
  storyId: string,
  notes: string,
  candidates: Array<{ id: string; label: string }>, // other entities in the same story
): Promise<void>
```

Behavior:

1. Extract closed `[[Label]]` references from the submitted notes text.
2. Resolve each label to an entity id via case-insensitive exact match
   against `candidates` (entities in the same story, excluding the
   source itself). Unresolved labels (no match) are silently skipped —
   not an error, matches Obsidian's "unresolved link" concept.
   Duplicate-labeled entities resolve to the first match by id order
   (documented limitation, not handled further).
3. Diff against the source's current outgoing edges where
   `label = "linked"`: delete edges no longer represented in the parsed
   set, upsert (`ignoreDuplicates: true`, same pattern as today) edges
   newly present.

`candidates` is fetched by the caller the same way `linkMentions` already
does today (`select id, label from entities where story_id = :storyId`,
excluding the source id for the entity case). Called from
`createEntity`/`updateEntity` (entity notes → other entities in the
story) and `createStory`/`updateStory` (story notes → its own entities)
after the row itself is written, in the same place `linkMentions` used to
run.

**Manual relationships are untouched.** The existing `createEntityEdge`
form (arbitrary custom labels, e.g. "secretly works for") is a completely
separate mechanism from `"linked"`-labeled edges; `syncWikiLinks` only
ever touches edges it labeled itself, so it can never delete something
typed in by hand through that other form.

## Live-preview mechanics

A custom CodeMirror `ViewPlugin` (`src/lib/markdown-live-preview.ts`)
builds a `DecorationSet` on every document/selection change:

- **Headers, bold, italic** — read from the markdown parser's syntax
  tree (`syntaxTree(view.state)`, via `@codemirror/lang-markdown`'s
  built-in lezer grammar: `ATXHeading1..6`, `StrongEmphasis`,
  `Emphasis`). The syntax marks (`#`, `**`, `*`) are hidden and the
  content is styled (larger/bold/italic) — *except* on whatever line the
  cursor currently sits on, which shows raw markdown untouched. This is
  the core "live preview" behavior.
- **`[[Wiki Links]]`** — the lezer markdown grammar doesn't parse this
  syntax, so it's a manual regex scan per visible line instead of a
  syntax-tree walk. A resolved match renders as a pill (background +
  border, brackets hidden); an unresolved match (label doesn't match any
  `entityOptions`) renders as a dashed/red-tinted pill instead, so broken
  links are visible at a glance. Same cursor-on-line exception as above.
- **Click-to-navigate** — an `EditorView.domEventHandlers({ click })`
  handler checks whether a click landed inside a wiki-link decoration,
  resolves the label against `entityOptions`, and calls
  `onNavigateToEntity(id)` if provided. The host dialog wires this to
  open that entity's own edit overlay.
- **Autocomplete** — `@codemirror/autocomplete`'s `autocompletion()`,
  with a completion source triggered by `/\[\[([^\]]*)$/` immediately
  before the cursor, offering fuzzy-matched labels from `entityOptions`,
  and inserting `Label]]` (closing the brackets) on selection.

## Error handling

- CodeMirror lives entirely client-side; server actions never interact
  with it directly, only the final markdown string via the hidden form
  input — identical contract to today's plain textarea.
- Unresolved or ambiguous wiki-links are soft/visual failures only (a
  differently-styled pill), never a validation error — a note is always
  valid regardless of what it links to.

## Testing

- `syncWikiLinks` (regex extraction, case-insensitive resolution,
  edge diffing) is pure, server-side, and branchy enough to deserve a
  real regression test — a new vitest unit test covers: closed-vs-open
  bracket matching, case-insensitivity, self-exclusion, unresolved
  labels, duplicate-label first-match resolution, and the
  delete-stale/insert-new diff behavior.
- The CodeMirror extension itself (decorations, autocomplete, click
  navigation) isn't realistically unit-testable; it gets verified by
  hand in the browser (typing to trigger live-preview styling,
  autocomplete popup appearing on `[[`, clicking a resolved link,
  confirming the active line reveals raw markdown) before this is
  considered done, per this project's "test the golden path in a
  browser" convention for UI work.
