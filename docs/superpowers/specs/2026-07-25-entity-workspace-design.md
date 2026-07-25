# Entity workspace (faux-fullscreen expanded editor)

## Context

`docs/superpowers/specs/2026-07-24-markdown-note-editor-design.md` added a
live-preview markdown editor to the compact entity/story edit dialogs. Both
dialogs already ship a disabled "Open full editor" button (`Maximize2` icon,
`title="Open full editor — coming soon"` / `"...will grow into the hub for
the whole story"`) that was never wired up. This spec wires it up: a
VS Code-style three-pane "faux-fullscreen" workspace — a nav tree on the
left, the markdown editor center-stage, and properties/relationships on the
right — for writing without the compact dialog's cramped vertical form.

## Non-goals

- No new data fetching. The workspace re-lays-out data the page already
  loads and passes to the compact dialogs (`entities`, `edges`, `stories`).
- Scoped to the **current story only** — not a multi-story workspace. The
  nav tree shows one story and its entities, not every story in the app.
- No "add relationship" or "add entity" affordance inside the workspace —
  the right pane's relationships section stays read-only, matching the
  compact dialog's existing backlinks list. Creating relationships/entities
  still happens through the existing left-panel forms outside this view.
- Only the notes text is dirty-tracked for the switch-selection guard — not
  the whole form (color/tags/relevance/etc. changes are not guarded).
- No dedicated full-page route. This stays a client-side overlay toggled by
  local component state, same integration model as the compact dialogs.

## Architecture

### `src/components/entity-workspace.tsx` (new)

A `"use client"` component rendering a fixed, full-viewport overlay
(`fixed inset-0`, above the 3D canvas) with a CSS grid: narrow left column
(nav tree), wide center column (editor), narrow right column
(properties/relationships). Mounted by `CreateEntityOverlay` and
`EditStoryOverlay` in place of their compact dialog when `expanded` is
true.

```ts
type WorkspaceSelection = { kind: "story" } | { kind: "entity"; id: string };

type EntityWorkspaceProps = {
  story: StoryInitialValues; // from edit-story-overlay.tsx, already has `notes`
  entities: EntityInitialValues[]; // from create-entity-form.tsx, pre-filtered to story.id by the caller
  edges: EdgeOption[]; // same shape as create-entity-form.tsx's EdgeOption
  initialSelection: WorkspaceSelection;
  updateEntityAction: (formData: FormData) => void | Promise<void>;
  updateStoryAction: (formData: FormData) => void | Promise<void>;
  onCollapse: () => void; // returns to the compact dialog
};
```

### Shared field-group extraction

To avoid forking form markup between compact and expanded layouts, two
small presentational components are extracted from the existing compact
forms (pure prop-driven, no new state):

- `src/components/entity-property-fields.tsx` — type/tags/color/
  relevance/scale/parent inputs, used by both `create-entity-form.tsx`
  (compact) and `entity-workspace.tsx` (expanded, right pane).
- `src/components/story-property-fields.tsx` — theme/color/status/bloom
  inputs, used by both `edit-story-overlay.tsx` (compact) and
  `entity-workspace.tsx` (expanded, right pane).

Each takes the same `value`/`onChange` pattern the current inline
`useState` fields already use, just lifted into a reusable component
instead of copy-pasted JSX.

### Toggling from the compact dialogs

`CreateEntityOverlay` and `EditStoryOverlay` each gain
`const [expanded, setExpanded] = useState(false)`. The existing disabled
`Maximize2` button becomes:

```tsx
<button
  type="button"
  onClick={() => setExpanded(true)}
  className="rounded-full p-1.5 text-slate-400 transition hover:text-slate-100"
  aria-label="Open full editor"
  title="Open full editor"
>
  <Maximize2 className="h-4 w-4" aria-hidden />
</button>
```

When `expanded` is true, the overlay renders `<EntityWorkspace ... />`
instead of its compact `<div className="... max-w-md ...">` dialog markup,
passing `onCollapse={() => setExpanded(false)}`. Collapsing does not close
the dialog entirely — it returns to the compact view with the same
`editingId`/story still active (matching the "toggle, not one-way" answer).

## Panes

### Left: nav tree

Story name at the top (click → `{ kind: "story" }`), its entities listed
below (click → `{ kind: "entity", id }`). Built from `entities.filter(e =>
e.story_id === story.id)` — no grouping by parent/children hierarchy for
v1, a flat list is sufficient (matches the mockup). The currently selected
item is visually highlighted (border/background per this app's existing
selection-state styling conventions, e.g. how the context panel highlights
things).

### Center: editor

A name/title text input (bound to whichever item is selected) above a
`MarkdownNoteEditor` given the bulk of the remaining vertical space. A
"Save" button submits the currently-active form (`updateEntityAction` in
entity mode, `updateStoryAction` in story mode) — same server actions the
compact dialogs already use, so error surfacing (`?error=` redirect) is
unchanged.

### Right: properties + relationships

- **Entity mode:** `<EntityPropertyFields>` (type/tags/color/relevance/
  scale/parent) above a read-only relationships block: reuses the same
  filter already in `create-entity-form.tsx`
  (`edge.target_id === selected.id && edge.label === "linked"` for
  backlinks, plus any edges with a custom label touching this entity) —
  extract that filter into a small shared helper so it isn't duplicated
  between the compact form and the workspace.
- **Story mode:** `<StoryPropertyFields>` (theme/color/status/bloom
  intensity) — no relationships block, since `entity_edges` cannot
  reference a story (documented FK constraint from the note-editor spec).

## Switching selection with unsaved notes

`MarkdownNoteEditor` gains an optional `onChange?: (value: string) => void`
prop (called alongside its existing internal `setValue`, no behavior
change for existing callers that don't pass it). `EntityWorkspace` uses
this to track the current notes value against the value it loaded for the
active selection. Clicking a different nav item when the two differ shows
`window.confirm("Discard unsaved changes to this note?")`; canceling
leaves the current selection and edit in place, confirming discards the
edit and loads the newly-selected item's notes fresh into the editor
(remounting `MarkdownNoteEditor` with a `key` on the selection, same
remount-on-switch pattern already used for `CreateEntityForm` in
`create-entity-overlay.tsx`).

## Error handling & testing

- No new error-handling surface: saves go through the existing server
  actions and their existing `?error=` redirect convention.
- No pure-logic extraction warranted: the nav tree is a one-line filter,
  not complex branching logic like `wiki-links.ts`'s parsing/resolution/
  diffing was.
- Not unit-testable in any real sense (a 3-pane client layout with
  selection state, dirty-tracking, and an embedded third-party editor) —
  verified by hand in the browser. No browser automation tool was
  available during the note-editor work either; the same caveat applies
  here, so this leans on careful code review plus an explicit
  human-verification checklist before this is considered done.
