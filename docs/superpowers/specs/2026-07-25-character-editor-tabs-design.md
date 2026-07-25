# Character editor: tabs, formatting toolbar, beat sheet, compact right panel

## Context

`docs/superpowers/specs/2026-07-25-entity-workspace-design.md` added the
3-pane fullscreen workspace (`entity-workspace.tsx`): left nav tree, center
`MarkdownNoteEditor` bound to `entities.notes`, right property/relationships
panel. Manual browser testing (Playwright, headless Chromium against a
running dev server) surfaced two things once real content was loaded:

1. The right panel's CSS Grid rows had no `min-w-0`, so a `<select>`'s
   widest `<option>` (a long entity label in the parent dropdown) forced
   the whole single-column track wider than its `w-72` container — every
   row bled past the viewport edge. (Fixed separately, not part of this
   spec.)
2. The editor itself doesn't feel like a writing surface: no formatting
   toolbar, and a character entity like "Elle Voss" has nowhere to hold
   structured character data or reference the story's beat structure while
   writing her notes — everything is one plain notes field.

This spec covers the second problem: turning the center pane into a proper
tabbed writing surface for character entities, plus a shared formatting
toolbar for every entity type's notes editor.

The story's `plot`-type entities (e.g. "Act I -- The Anomaly", "Act II --
The Lattice and the Team") chained via `entity_edges` "leads into"
relationships are the closest existing thing to a "beat sheet" — there is
no dedicated beat/scene schema anywhere in the app today.

## Non-goals

- No new entity type, no `beat` schema, no ordering/position field. The
  Beat Sheet tab is a read-only view over existing `plot` entities and
  existing `entity_edges` relationships — it does not create new data.
- No plain-text mention scanning. "If this entity is mentioned" is
  satisfied by the existing wiki-link backlinks (`getBacklinks`) and manual
  relationships (`getManualRelationships`) already shown in the right
  panel's Relationships section — no new indexing/search logic.
- Tabs apply to **character-type entities only**. Plot and note entities
  keep today's single-notes editor (they do get the new formatting
  toolbar, since that's generic to `MarkdownNoteEditor`).
- No retroactive templating. Existing characters (e.g. Elle Voss) start
  with an empty Character Data field; the `## Role` / `## Motivation` /
  `## Arc` / `## Voice` template is only inserted as the default value when
  a *new* character entity is created.
- No toolbar state beyond simple insert/wrap transactions (no bold/italic
  "active state" highlighting based on cursor position) — out of scope for
  v1, matches the minimal-shortcuts approach already used elsewhere in this
  editor.

## Data model change

One migration, following the existing pattern in `0003_story_notes.sql`:

```sql
-- 0004_entity_character_sheet.sql
alter table public.entities
  add column character_sheet text not null default '';
```

No new tables. `character_sheet` is a plain text column, edited with the
same `MarkdownNoteEditor` used for `notes` — same storage shape as the
existing `notes`/`theme` columns, no jsonb, no new indexes (RLS already
covers the whole `entities` row).

## Components

### `src/components/markdown-toolbar.tsx` (new)

A row of buttons above every `MarkdownNoteEditor` instance (all entity
types — this is a generic editor improvement, not character-specific):
**Bold, Italic, H1, H2, H3, Bullet list, Numbered list, Blockquote, Link,
Wiki-link**.

Each button performs a CodeMirror 6 selection transaction against the
`EditorView` instance:

- **Wrap** commands (Bold `**`, Italic `*`, Link `[text](url)`, Wiki-link
  `[[label]]`): wrap the current selection, or insert placeholder text and
  select it if nothing is selected (e.g. clicking Bold with no selection
  inserts `**bold**` with "bold" selected, ready to type over).
- **Line-prefix** commands (H1–H3 `#`/`##`/`###`, Bullet `- `, Numbered
  `1. `, Blockquote `> `): apply to the start of the current line(s) in the
  selection, toggling off if the prefix is already present (clicking H2 on
  a line that already starts with `## ` removes it rather than stacking
  `## ## `).

`MarkdownNoteEditor` needs a ref to its `EditorView` to let the toolbar
dispatch transactions — `@uiw/react-codemirror` exposes this via its
`onCreateEditor` prop, stored in a `useRef` and passed down to
`MarkdownToolbar` as a prop.

```tsx
type MarkdownToolbarProps = {
  viewRef: React.RefObject<EditorView | null>;
};
```

The toolbar is purely a dispatcher onto the existing editor — it holds no
state of its own and doesn't know or care whether it's editing `notes`,
`character_sheet`, or a beat's notes.

### `src/components/entity-workspace.tsx` (modified)

`EntityWorkspacePane` branches on `entity.type`:

- **`type !== "character"`** (plot, note): unchanged single-editor layout,
  now rendering `<MarkdownToolbar>` above the `MarkdownNoteEditor` for
  `notes`.
- **`type === "character"`**: renders a tab strip (`Notes` / `Beat Sheet`
  / `Character Data`) above the editor area. Tab state is local
  (`useState<"notes" | "beats" | "character">("notes")`), resets to
  `"notes"` when the selected entity changes (same remount-on-`key`
  pattern already used for the notes editor when switching selection).
  - **Notes tab**: today's `MarkdownNoteEditor` bound to `entity.notes`,
    unchanged, with the toolbar above it.
  - **Character Data tab**: a second `MarkdownNoteEditor` instance bound to
    `entity.character_sheet`, its own toolbar, its own dirty-tracking
    (same discard-confirmation pattern as Notes — see below).
  - **Beat Sheet tab**: `<BeatSheetView storyId={entity.story_id}
    entities={entities} edges={edges} />` (new, `src/components/beat-sheet-view.tsx`).
    Read-only. No toolbar.

Both editable tabs (Notes, Character Data) participate in the existing
unsaved-changes guard (`notesDirty` in `EntityWorkspace`) — switching tabs
with unsaved changes in either does **not** need its own confirmation
(tab switch keeps both fields' local state mounted, nothing is discarded
by switching tabs, only by switching *entities* or collapsing the
workspace, same as today). This means `notesDirty` needs to become "is
either field dirty," and the single `<form>`'s submit already posts both
`notes` and `character_sheet` hidden inputs together — one Save button
saves whichever tab(s) changed, consistent with the rest of this form
(color/tags/relevance already all save together today).

### `src/components/beat-sheet-view.tsx` (new)

Read-only. Given the story's entities and edges:

1. Filter `entities` to `type === "plot"` for this `story_id`.
2. Build the "leads into" chain from `entity_edges` (reusing
   `getManualRelationships`/the relationship-edge helpers already in
   `src/lib/entity-relationships.ts`): start from the plot entity with no
   incoming "leads into" edge (the head of the chain), follow outgoing
   "leads into" edges to order the rest.
3. If the plot entities don't form one clean chain (a branch, a cycle, more
   than one head, or an entity with no "leads into" edge at all), don't
   error — fall back to listing all plot entities in their existing
   creation order (`created_at`) with no connecting arrows, same data,
   just unordered-chain presentation.
4. Render each beat as a label heading + its `notes`, using
   `MarkdownNoteEditor` in **read-only** mode (`@uiw/react-codemirror`
   supports `editable={false}` / `readOnly` — reuses the same live-preview
   decoration extensions so headings/bold/wiki-links still render styled,
   without shipping a second markdown-rendering path).

Editing a beat still happens by navigating to that plot entity directly
(clicking its label in the left nav, same as any other entity) — the Beat
Sheet tab itself has no edit affordance, matching the "read-only reference
view" decision.

### Right panel layout fix

`entity-workspace.tsx`'s right panel container
(`grid w-72 shrink-0 gap-4 overflow-y-auto border-l ...`) currently
stretches to fill the pane's full height (flex default
`align-items: stretch`). Add `self-start` so it sizes to its content and
sits at the top of the pane instead of stretching into empty space below
when the property fields + relationships list are shorter than the
viewport. No content changes — `EntityPropertyFields` and the
Relationships/backlinks block stay exactly as they are today.

## Architecture summary (why this shape)

- **Toolbar as a dumb dispatcher, not new editor state**: keeps
  `MarkdownNoteEditor` the single source of truth for its own value: the
  toolbar mutates the CodeMirror document directly via transactions, which
  flows back through the existing `onChange` handler unchanged. No
  duplicate state to keep in sync.
- **Two text columns instead of one structured blob**: `character_sheet`
  is a sibling of `notes`, not a nested field inside it — keeps both
  independently editable/dirty-tracked with the exact same component and
  save path already proven for `notes`, no new form-serialization
  machinery.
- **Beat Sheet as a read view over existing data**: no new schema, no
  duplication — if a beat's notes change, the Beat Sheet tab reflects it
  immediately because it reads the same `entities`/`edges` props already
  loaded for the whole workspace.

## Error handling & testing

- No new error-handling surface for saves: the single `<form>` still posts
  to `updateEntityAction`, same `?error=` redirect convention as every
  other field on this form today.
- `BeatSheetView`'s chain-building has one real edge case worth a plain
  assertion-style check: a story with plot entities but no "leads into"
  edges at all (fresh story, nothing linked yet) must render the fallback
  creation-order list, not crash or render nothing. Worth a small
  `describe`-free sanity check in whatever test file already covers
  `entity-relationships.ts`, if one exists — otherwise a one-off manual
  check during implementation is sufficient (matches this codebase's
  existing testing posture: no test runner is currently wired up for
  component-level UI, per the entity-workspace spec's own testing note).
- Manual verification in-browser (Playwright against the dev server, same
  method used to find the original overflow bug): confirm toolbar buttons
  correctly wrap/toggle syntax, tab switching preserves unsaved edits in
  both fields, Beat Sheet renders the Act I → II → III chain in order for
  LTTC-1, and the right panel no longer stretches past its content.
