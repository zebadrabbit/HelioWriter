# Entity Workspace Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire up the previously-disabled "Open full editor" button into a VS Code-style three-pane faux-fullscreen workspace (nav tree / markdown editor / properties+relationships) for both entities and stories.

**Architecture:** Extract the existing compact dialogs' non-notes fields into small reusable `EntityPropertyFields`/`StoryPropertyFields` components (used by both compact and expanded views, no behavior change to the compact dialogs). Add a new `EntityWorkspace` component that composes those plus `MarkdownNoteEditor` into the three-pane layout, toggled from local `expanded` state in `CreateEntityOverlay`/`EditStoryOverlay`.

**Tech Stack:** Next.js 16, React 19, existing `MarkdownNoteEditor`/CodeMirror from the prior markdown-note-editor plan, vitest.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-25-entity-workspace-design.md`.
- Scoped to the **current story only** — the nav tree shows one story and its entities, not every story in the app.
- Right pane relationships are **read-only** — no add-relationship/add-entity UI inside the workspace.
- Only the **notes text** is dirty-tracked for the switch-selection confirm — not the whole form.
- **Deviations from the spec, found during planning (not up for debate, just documenting where implementation detail had to fill a gap the spec left open):**
  1. `CreateEntityOverlay` currently receives a narrowed `stories` prop (`{id, name}[]`, mapped down from the full records in `page.tsx`) and has no `updateStoryAction` prop at all. `EditStoryOverlay` currently receives a narrowed `entities` prop type (missing `color`/`scale`) and has no `updateEntityAction` prop at all. Both need widening/adding so the workspace (which can show either a story or any of its entities) has everything it needs regardless of which overlay opened it. `page.tsx` already holds the full data — this is a prop-plumbing fix, not a new data fetch.
  2. Switching the *outer* `editingId` (via a wiki-link click inside the workspace, dispatching the existing global `EDIT_ENTITY_EVENT`, or via clicking a different body in the 3D canvas, dispatching `OPEN_EVENT`) must **not** collapse the workspace back to the compact dialog — it should stay expanded and jump to the new entity/story. This falls out for free by giving the rendered `<EntityWorkspace>` a `key={editingId}` (or `key={story.id}` in the story overlay): when `editingId`/the story changes, React remounts `EntityWorkspace` fresh with a new `initialSelection`, and `expanded` state (owned by the parent overlay, untouched by those two event handlers) simply stays `true`. `expanded` only resets to `false` on an explicit close (Escape, the ✕ button) or the "press N for a new entity" hotkey.
  3. Saving from within the workspace uses the exact same server actions as the compact dialogs (`updateEntityAction`/`updateStoryAction`), which `redirect()` on success — this triggers a full page navigation/reload, same as the compact dialogs already do today. No special "stay in the workspace after save" handling is needed or in scope; this is pre-existing behavior the workspace inherits unchanged.
- Every task that touches `.ts`/`.tsx` files ends with `npx tsc --noEmit` passing and `npx vitest run` showing no new failures (baseline before this plan: 17 tests, 3 files, all passing).
- **No browser automation tool is available this session** (same as the prior markdown-note-editor plan) — every task's "verify" step is `tsc`/`vitest` plus careful reading; a full interactive walkthrough is deferred to the human at the end (Task 8 compiles the checklist).

---

### Task 1: Shared relationship helpers

**Files:**
- Create: `src/lib/entity-relationships.ts`
- Test: `src/lib/entity-relationships.test.ts`

**Interfaces:**
- Consumes: `WIKI_LINK_LABEL` from `@/lib/wiki-links` (existing, from the prior plan).
- Produces (used by Task 5): `export type RelationshipEdge = { source_id: string; target_id: string; label: string | null }`, `export type EntityRef = { id: string; label: string }`, `export type ManualRelationship = { label: string; otherLabel: string; direction: "incoming" | "outgoing" }`, `export function getBacklinks(entityId: string, edges: RelationshipEdge[], entities: EntityRef[]): EntityRef[]`, `export function getManualRelationships(entityId: string, edges: RelationshipEdge[], entities: EntityRef[]): ManualRelationship[]`.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/entity-relationships.test.ts`:

```ts
import { describe, expect, it } from "vitest";

import { getBacklinks, getManualRelationships } from "./entity-relationships";

const entities = [
  { id: "a", label: "Bernard Kessler" },
  { id: "b", label: "Dot Reyes" },
  { id: "c", label: "The Lattice" },
];

describe("getBacklinks", () => {
  it("returns entities that link to the target via a wiki-link edge", () => {
    const edges = [{ source_id: "a", target_id: "c", label: "linked" }];
    expect(getBacklinks("c", edges, entities)).toEqual([{ id: "a", label: "Bernard Kessler" }]);
  });

  it("ignores edges with a different label", () => {
    const edges = [{ source_id: "a", target_id: "c", label: "mentors" }];
    expect(getBacklinks("c", edges, entities)).toEqual([]);
  });

  it("ignores edges not targeting this entity", () => {
    const edges = [{ source_id: "a", target_id: "b", label: "linked" }];
    expect(getBacklinks("c", edges, entities)).toEqual([]);
  });

  it("drops a backlink whose source entity no longer exists", () => {
    const edges = [{ source_id: "missing", target_id: "c", label: "linked" }];
    expect(getBacklinks("c", edges, entities)).toEqual([]);
  });
});

describe("getManualRelationships", () => {
  it("returns an outgoing relationship when this entity is the source", () => {
    const edges = [{ source_id: "a", target_id: "b", label: "mentors" }];
    expect(getManualRelationships("a", edges, entities)).toEqual([
      { label: "mentors", otherLabel: "Dot Reyes", direction: "outgoing" },
    ]);
  });

  it("returns an incoming relationship when this entity is the target", () => {
    const edges = [{ source_id: "a", target_id: "b", label: "mentors" }];
    expect(getManualRelationships("b", edges, entities)).toEqual([
      { label: "mentors", otherLabel: "Bernard Kessler", direction: "incoming" },
    ]);
  });

  it("excludes wiki-link-labeled edges", () => {
    const edges = [{ source_id: "a", target_id: "b", label: "linked" }];
    expect(getManualRelationships("a", edges, entities)).toEqual([]);
  });

  it("falls back to 'related' for a null label", () => {
    const edges = [{ source_id: "a", target_id: "b", label: null }];
    expect(getManualRelationships("a", edges, entities)).toEqual([
      { label: "related", otherLabel: "Dot Reyes", direction: "outgoing" },
    ]);
  });

  it("drops a relationship whose other-side entity no longer exists", () => {
    const edges = [{ source_id: "a", target_id: "missing", label: "mentors" }];
    expect(getManualRelationships("a", edges, entities)).toEqual([]);
  });

  it("ignores edges not touching this entity at all", () => {
    const edges = [{ source_id: "a", target_id: "b", label: "mentors" }];
    expect(getManualRelationships("c", edges, entities)).toEqual([]);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/lib/entity-relationships.test.ts`
Expected: FAIL — `Cannot find module './entity-relationships'`.

- [ ] **Step 3: Write the implementation**

Create `src/lib/entity-relationships.ts`:

```ts
import { WIKI_LINK_LABEL } from "./wiki-links";

export type RelationshipEdge = { source_id: string; target_id: string; label: string | null };
export type EntityRef = { id: string; label: string };

export function getBacklinks(entityId: string, edges: RelationshipEdge[], entities: EntityRef[]): EntityRef[] {
  return edges
    .filter((edge) => edge.target_id === entityId && edge.label === WIKI_LINK_LABEL)
    .map((edge) => entities.find((entity) => entity.id === edge.source_id))
    .filter((entity): entity is EntityRef => Boolean(entity));
}

export type ManualRelationship = { label: string; otherLabel: string; direction: "incoming" | "outgoing" };

export function getManualRelationships(entityId: string, edges: RelationshipEdge[], entities: EntityRef[]): ManualRelationship[] {
  const relationships: ManualRelationship[] = [];
  for (const edge of edges) {
    if (edge.label === WIKI_LINK_LABEL) {
      continue;
    }
    if (edge.source_id === entityId) {
      const other = entities.find((entity) => entity.id === edge.target_id);
      if (other) {
        relationships.push({ label: edge.label ?? "related", otherLabel: other.label, direction: "outgoing" });
      }
    } else if (edge.target_id === entityId) {
      const other = entities.find((entity) => entity.id === edge.source_id);
      if (other) {
        relationships.push({ label: edge.label ?? "related", otherLabel: other.label, direction: "incoming" });
      }
    }
  }
  return relationships;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/lib/entity-relationships.test.ts`
Expected: PASS, all 10 tests green.

- [ ] **Step 5: Commit**

```bash
git add src/lib/entity-relationships.ts src/lib/entity-relationships.test.ts
git commit -m "Add shared backlink/relationship lookup helpers"
```

---

### Task 2: Extract `EntityPropertyFields`

**Files:**
- Create: `src/components/entity-property-fields.tsx`
- Modify: `src/components/create-entity-form.tsx`

**Interfaces:**
- Produces (used by Task 2's own consumer and Task 5): default export `EntityPropertyFields` with props `{ type: string; tags: string[]; color: string; relevance: number; scale: number; parentId: string | null; parentCandidates: Array<{ id: string; label: string; type: string }>; parentDisabled?: boolean }`. Renders (no `<form>`/`<label>` wrapper of its own beyond its fields) the Type select, Tags input, Color/Hex pair, Relevance/Scale sliders, and Parent select+hint — as a React fragment, so it composes into whatever `<form>` the caller already has.

- [ ] **Step 1: Create the component**

Create `src/components/entity-property-fields.tsx`, moving the Type/Tags/Color/Relevance-Scale/Parent JSX and the color-state logic out of `create-entity-form.tsx` verbatim:

```tsx
"use client";

import { useState } from "react";

type EntityPropertyFieldsProps = {
  type: string;
  tags: string[];
  color: string;
  relevance: number;
  scale: number;
  parentId: string | null;
  parentCandidates: Array<{ id: string; label: string; type: string }>;
  parentDisabled?: boolean;
};

function normalizeHexColor(value: string) {
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return "#6aa3ff";
}

export default function EntityPropertyFields({
  type,
  tags,
  color: initialColor,
  relevance: initialRelevance,
  scale: initialScale,
  parentId,
  parentCandidates,
  parentDisabled = false,
}: EntityPropertyFieldsProps) {
  const [color, setColor] = useState(initialColor);
  const [relevance, setRelevance] = useState(String(initialRelevance));
  const [scale, setScale] = useState(String(initialScale));

  return (
    <>
      <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
        Type
        <select
          name="type"
          defaultValue={type}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm normal-case text-slate-100 outline-none focus:border-slate-500"
        >
          <option value="character">character</option>
          <option value="plot">plot</option>
          <option value="note">note</option>
        </select>
      </label>

      <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
        Tags
        <input
          name="tags"
          placeholder="Comma separated"
          defaultValue={tags.join(", ")}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm normal-case text-slate-100 outline-none focus:border-slate-500"
        />
      </label>

      <div className="grid grid-cols-[auto_1fr] gap-3">
        <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
          Color
          <input
            type="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            className="h-10 w-14 rounded border border-slate-700 bg-slate-900 p-1"
            aria-label="Entity color picker"
          />
        </label>
        <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
          Hex
          <input
            name="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            onBlur={(event) => setColor(normalizeHexColor(event.target.value))}
            placeholder="#6aa3ff"
            className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
          Relevance to theme
          <input
            type="range"
            name="relevance"
            min="0"
            max="1"
            step="0.05"
            value={relevance}
            onChange={(event) => setRelevance(event.target.value)}
          />
        </label>
        <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
          Importance (scale)
          <input
            type="range"
            name="scale"
            min="0"
            max="1"
            step="0.05"
            value={scale}
            onChange={(event) => setScale(event.target.value)}
          />
        </label>
      </div>

      <div className="grid gap-1">
        <select
          name="parent_id"
          disabled={parentDisabled}
          defaultValue={parentId ?? ""}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none disabled:cursor-not-allowed disabled:opacity-60 focus:border-slate-500"
        >
          <option value="">No parent</option>
          {parentCandidates.map((entity) => (
            <option key={entity.id} value={entity.id}>
              {entity.label} ({entity.type})
            </option>
          ))}
        </select>
        <p className="text-xs text-slate-500">
          Setting a parent renders this entity as a moon orbiting it (e.g. a subplot orbiting its plot).
        </p>
      </div>
    </>
  );
}
```

- [ ] **Step 2: Use it in `create-entity-form.tsx`**

In `src/components/create-entity-form.tsx`:

1. Add the import: `import EntityPropertyFields from "@/components/entity-property-fields";`
2. Remove the now-unused `normalizeHexColor` function (moved into `entity-property-fields.tsx`).
3. Remove the `color`/`relevance`/`scale` `useState` declarations from `CreateEntityForm` (lines currently reading `const [color, setColor] = useState(initialValues?.color ?? "#6aa3ff");`, `const [relevance, setRelevance] = useState(String(initialValues?.relevance ?? 0.5));`, `const [scale, setScale] = useState(String(initialValues?.scale ?? 0.5));`) — they're now owned internally by `EntityPropertyFields`.
4. Replace the Type `<label>` block, the Tags `<label>` block, the Color/Hex `<div className="grid grid-cols-[auto_1fr] gap-3">` block, the Relevance/Scale `<div className="grid grid-cols-2 gap-3">` block, and the Parent `<div className="grid gap-1">` block — all five of them — with a single:

```tsx
      <EntityPropertyFields
        type={initialValues?.type ?? "character"}
        tags={initialValues?.tags ?? []}
        color={initialValues?.color ?? "#6aa3ff"}
        relevance={initialValues?.relevance ?? 0.5}
        scale={initialValues?.scale ?? 0.5}
        parentId={initialValues?.parent_id ?? null}
        parentCandidates={parentCandidates}
        parentDisabled={!storyId}
      />
```

Place it where the Type field used to be (right after the Story `<select>`, before the Name `<input>`) — this changes the compact form's field order slightly (Type/Tags/Color/Relevance-Scale/Parent all now appear together right after Story, before Name/Notes/backlinks/Tags used to be split up before). Read the current file first and use your judgment on the exact insertion point, but the net effect must be: every field that was previously rendered is still rendered, with the same `name` attributes, and `EntityPropertyFields` replaces exactly the five blocks listed above (nothing else changes — Story select, Name input, `MarkdownNoteEditor`, backlinks block, and the submit button all stay exactly as they are, in place).

- [ ] **Step 3: Typecheck and run tests**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run`
Expected: all existing tests still pass (this task doesn't touch anything under `src/lib/`).

- [ ] **Step 4: Commit**

```bash
git add src/components/entity-property-fields.tsx src/components/create-entity-form.tsx
git commit -m "Extract EntityPropertyFields from the compact entity form"
```

---

### Task 3: Extract `StoryPropertyFields`

**Files:**
- Create: `src/components/story-property-fields.tsx`
- Modify: `src/components/edit-story-overlay.tsx`

**Interfaces:**
- Produces (used by Task 3's own consumer and Task 5): default export `StoryPropertyFields` with props `{ color: string; bloomIntensity: number; status: string }`. Renders the Color/Hex pair, Star bloom slider, and Status select as a React fragment.

- [ ] **Step 1: Create the component**

Create `src/components/story-property-fields.tsx`:

```tsx
"use client";

import { useState } from "react";

type StoryPropertyFieldsProps = {
  color: string;
  bloomIntensity: number;
  status: string;
};

function normalizeHexColor(value: string) {
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return "#6aa3ff";
}

export default function StoryPropertyFields({
  color: initialColor,
  bloomIntensity: initialBloomIntensity,
  status,
}: StoryPropertyFieldsProps) {
  const [color, setColor] = useState(initialColor);
  const [bloomIntensity, setBloomIntensity] = useState(initialBloomIntensity);

  return (
    <>
      <div className="grid grid-cols-[auto_1fr] gap-3">
        <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
          Color
          <input
            type="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            className="h-10 w-14 rounded border border-slate-700 bg-slate-900 p-1"
            aria-label="Story color picker"
          />
        </label>
        <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
          Hex
          <input
            name="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            onBlur={(event) => setColor(normalizeHexColor(event.target.value))}
            className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
          />
        </label>
      </div>

      <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
        <span className="flex items-center justify-between normal-case">
          <span>Star bloom</span>
          <span className="text-slate-500">{bloomIntensity.toFixed(1)}x</span>
        </span>
        <input
          type="range"
          name="bloom_intensity"
          min={0.2}
          max={3}
          step={0.1}
          value={bloomIntensity}
          onChange={(event) => setBloomIntensity(Number(event.target.value))}
          className="accent-sky-400"
        />
      </label>

      <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
        Status
        <select
          name="status"
          defaultValue={status}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm normal-case text-slate-100 outline-none focus:border-slate-500"
        >
          <option value="active">active</option>
          <option value="paused">paused</option>
          <option value="discovery">discovery</option>
          <option value="complete">complete</option>
        </select>
      </label>
    </>
  );
}
```

- [ ] **Step 2: Use it in `edit-story-overlay.tsx`**

In `src/components/edit-story-overlay.tsx`:

1. Add the import: `import StoryPropertyFields from "@/components/story-property-fields";`
2. In `StoryForm`, remove the now-unused `normalizeHexColor` function reference (it's still used by nothing else in this file — remove the function itself too, since it moved into `story-property-fields.tsx`) and remove `const [color, setColor] = useState(story.color);` and `const [bloomIntensity, setBloomIntensity] = useState(story.bloom_intensity);`.
3. Replace the Color/Hex `<div className="grid grid-cols-[auto_1fr] gap-3">` block, the Star bloom `<label>` block, and the Status `<label>` block — all three — with:

```tsx
      <StoryPropertyFields color={story.color} bloomIntensity={story.bloom_intensity} status={story.status} />
```

Place it where the Color/Hex block used to be (right after the `MarkdownNoteEditor` line, before the submit button). Everything else in `StoryForm` (the hidden `story_id` input, Name input, Central theme textarea, `MarkdownNoteEditor`, submit button) stays exactly as-is.

- [ ] **Step 3: Typecheck and run tests**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run`
Expected: all existing tests still pass.

- [ ] **Step 4: Commit**

```bash
git add src/components/story-property-fields.tsx src/components/edit-story-overlay.tsx
git commit -m "Extract StoryPropertyFields from the compact story form"
```

---

### Task 4: `MarkdownNoteEditor` gains optional `onChange`/`height` props

**Files:**
- Modify: `src/components/markdown-note-editor.tsx`

**Interfaces:**
- Produces (used by Task 5): `MarkdownNoteEditorProps` gains two optional fields: `onChange?: (value: string) => void` and `height?: string` (default `"200px"`, preserving today's behavior for every existing caller that doesn't pass it).

- [ ] **Step 1: Add the props**

In `src/components/markdown-note-editor.tsx`, change:

```ts
type MarkdownNoteEditorProps = {
  name: string;
  defaultValue: string;
  entityOptions: WikiLinkTarget[];
};

export default function MarkdownNoteEditor({ name, defaultValue, entityOptions }: MarkdownNoteEditorProps) {
```

to:

```ts
type MarkdownNoteEditorProps = {
  name: string;
  defaultValue: string;
  entityOptions: WikiLinkTarget[];
  onChange?: (value: string) => void;
  height?: string;
};

export default function MarkdownNoteEditor({ name, defaultValue, entityOptions, onChange, height = "200px" }: MarkdownNoteEditorProps) {
```

And change the `CodeMirror` element's `height="200px"` and `onChange={(nextValue) => setValue(nextValue)}` to:

```tsx
        <CodeMirror
          value={value}
          height={height}
          theme="dark"
          basicSetup={{ lineNumbers: false, foldGutter: false }}
          extensions={extensions}
          onChange={(nextValue) => {
            setValue(nextValue);
            onChange?.(nextValue);
          }}
        />
```

No other lines in this file change — every existing caller (`create-entity-form.tsx`, `edit-story-overlay.tsx`) omits both new props and keeps behaving exactly as before.

- [ ] **Step 2: Typecheck and run tests**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run`
Expected: all existing tests still pass.

- [ ] **Step 3: Commit**

```bash
git add src/components/markdown-note-editor.tsx
git commit -m "Add optional onChange/height props to MarkdownNoteEditor"
```

---

### Task 5: `EntityWorkspace` component

**Files:**
- Create: `src/components/entity-workspace.tsx`

**Interfaces:**
- Consumes: `MarkdownNoteEditor` from `@/components/markdown-note-editor` (Task 4), `EntityPropertyFields` from `@/components/entity-property-fields` (Task 2), `StoryPropertyFields` from `@/components/story-property-fields` (Task 3), `getBacklinks`/`getManualRelationships`/`type RelationshipEdge` from `@/lib/entity-relationships` (Task 1).
- Produces (used by Task 6 and Task 7): default export `EntityWorkspace` and `export type WorkspaceSelection = { kind: "story" } | { kind: "entity"; id: string }`, with props:

```ts
type WorkspaceEntity = {
  id: string;
  story_id: string;
  type: string;
  label: string;
  notes: string;
  tags: string[];
  color: string;
  parent_id: string | null;
  relevance: number;
  scale: number;
};

type WorkspaceStory = {
  id: string;
  name: string;
  theme: string;
  status: string;
  color: string;
  bloom_intensity: number;
  notes: string;
};

type EntityWorkspaceProps = {
  story: WorkspaceStory;
  entities: WorkspaceEntity[]; // pre-filtered to this story by the caller
  edges: RelationshipEdge[];
  initialSelection: WorkspaceSelection;
  updateEntityAction: (formData: FormData) => void | Promise<void>;
  updateStoryAction: (formData: FormData) => void | Promise<void>;
  onCollapse: () => void;
};
```

These `WorkspaceEntity`/`WorkspaceStory` shapes are defined locally in this file (not imported from `create-entity-form.tsx`/`edit-story-overlay.tsx`) specifically to avoid a circular import — `markdown-note-editor.tsx` already imports `EDIT_ENTITY_EVENT` from `create-entity-overlay.tsx`, and this file will be imported by both overlay files, so keeping its own prop types self-contained (relying on TypeScript's structural typing to accept the callers' richer objects) sidesteps the cycle entirely. `EntityInitialValues` (from `create-entity-form.tsx`) and `StoryInitialValues` (from `edit-story-overlay.tsx`) both already satisfy `WorkspaceEntity`/`WorkspaceStory` structurally — no mapping needed at call sites.

- [ ] **Step 1: Create the component**

Create `src/components/entity-workspace.tsx`:

```tsx
"use client";

import { useMemo, useState } from "react";

import EntityPropertyFields from "@/components/entity-property-fields";
import MarkdownNoteEditor from "@/components/markdown-note-editor";
import StoryPropertyFields from "@/components/story-property-fields";
import { getBacklinks, getManualRelationships, type RelationshipEdge } from "@/lib/entity-relationships";

type WorkspaceEntity = {
  id: string;
  story_id: string;
  type: string;
  label: string;
  notes: string;
  tags: string[];
  color: string;
  parent_id: string | null;
  relevance: number;
  scale: number;
};

type WorkspaceStory = {
  id: string;
  name: string;
  theme: string;
  status: string;
  color: string;
  bloom_intensity: number;
  notes: string;
};

export type WorkspaceSelection = { kind: "story" } | { kind: "entity"; id: string };

type EntityWorkspaceProps = {
  story: WorkspaceStory;
  entities: WorkspaceEntity[];
  edges: RelationshipEdge[];
  initialSelection: WorkspaceSelection;
  updateEntityAction: (formData: FormData) => void | Promise<void>;
  updateStoryAction: (formData: FormData) => void | Promise<void>;
  onCollapse: () => void;
};

function selectionKey(selection: WorkspaceSelection) {
  return selection.kind === "story" ? "story" : `entity:${selection.id}`;
}

export default function EntityWorkspace({
  story,
  entities,
  edges,
  initialSelection,
  updateEntityAction,
  updateStoryAction,
  onCollapse,
}: EntityWorkspaceProps) {
  const [selection, setSelection] = useState<WorkspaceSelection>(initialSelection);
  const [notesDirty, setNotesDirty] = useState(false);

  const selectedEntity = selection.kind === "entity" ? entities.find((entity) => entity.id === selection.id) : undefined;

  const requestSelect = (next: WorkspaceSelection) => {
    if (selectionKey(next) === selectionKey(selection)) {
      return;
    }
    if (notesDirty && !window.confirm("Discard unsaved changes to this note?")) {
      return;
    }
    setNotesDirty(false);
    setSelection(next);
  };

  const entityOptions = useMemo(() => entities.map((entity) => ({ id: entity.id, label: entity.label })), [entities]);

  const parentCandidates = useMemo(
    () => entities.filter((entity) => entity.id !== selectedEntity?.id),
    [entities, selectedEntity?.id],
  );

  return (
    <div className="fixed inset-0 z-50 flex bg-slate-950">
      <nav className="w-56 shrink-0 overflow-y-auto border-r border-slate-800 bg-slate-900/60 p-3">
        <button
          type="button"
          onClick={() => requestSelect({ kind: "story" })}
          className={`block w-full rounded-md px-2 py-1.5 text-left text-sm ${
            selection.kind === "story" ? "bg-slate-800 text-slate-100" : "text-slate-300 hover:bg-slate-800/60"
          }`}
        >
          {story.name}
        </button>
        <ul className="mt-1 grid gap-0.5 border-l border-slate-800 pl-2">
          {entities.map((entity) => (
            <li key={entity.id}>
              <button
                type="button"
                onClick={() => requestSelect({ kind: "entity", id: entity.id })}
                className={`block w-full rounded-md px-2 py-1.5 text-left text-sm ${
                  selection.kind === "entity" && selection.id === entity.id
                    ? "bg-slate-800 text-slate-100"
                    : "text-slate-400 hover:bg-slate-800/60"
                }`}
              >
                {entity.label}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div key={selectionKey(selection)} className="flex flex-1 overflow-hidden">
        {selection.kind === "story" ? (
          <StoryWorkspacePane
            story={story}
            entityOptions={entityOptions}
            updateStoryAction={updateStoryAction}
            onNotesChange={() => setNotesDirty(true)}
            onCollapse={onCollapse}
          />
        ) : selectedEntity ? (
          <EntityWorkspacePane
            entity={selectedEntity}
            entities={entities}
            entityOptions={entityOptions.filter((option) => option.id !== selectedEntity.id)}
            parentCandidates={parentCandidates}
            edges={edges}
            updateEntityAction={updateEntityAction}
            onNotesChange={() => setNotesDirty(true)}
            onCollapse={onCollapse}
          />
        ) : null}
      </div>
    </div>
  );
}

function StoryWorkspacePane({
  story,
  entityOptions,
  updateStoryAction,
  onNotesChange,
  onCollapse,
}: {
  story: WorkspaceStory;
  entityOptions: Array<{ id: string; label: string }>;
  updateStoryAction: (formData: FormData) => void | Promise<void>;
  onNotesChange: () => void;
  onCollapse: () => void;
}) {
  return (
    <form action={updateStoryAction} className="flex flex-1 overflow-hidden">
      <input type="hidden" name="story_id" value={story.id} />
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-6">
        <div className="flex items-center justify-between gap-3">
          <input
            required
            name="name"
            defaultValue={story.name}
            className="flex-1 bg-transparent text-xl font-medium text-slate-100 outline-none"
          />
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="submit"
              className="rounded-full border border-slate-600 px-4 py-1.5 text-sm text-slate-100 transition hover:border-slate-300"
            >
              Save
            </button>
            <button
              type="button"
              onClick={onCollapse}
              className="rounded-full px-2 py-1 text-slate-400 transition hover:text-slate-100"
              aria-label="Collapse"
            >
              ✕
            </button>
          </div>
        </div>
        <textarea
          required
          name="theme"
          rows={3}
          defaultValue={story.theme}
          placeholder="Central theme"
          className="rounded-lg border border-slate-700 bg-slate-950/60 px-4 py-3 text-sm text-slate-100 outline-none focus:border-cyan-300/60"
        />
        <div className="min-h-0 flex-1">
          <MarkdownNoteEditor name="notes" defaultValue={story.notes} entityOptions={entityOptions} height="100%" onChange={onNotesChange} />
        </div>
      </div>
      <div className="grid w-72 shrink-0 gap-4 overflow-y-auto border-l border-slate-800 bg-slate-900/40 p-4">
        <StoryPropertyFields color={story.color} bloomIntensity={story.bloom_intensity} status={story.status} />
      </div>
    </form>
  );
}

function EntityWorkspacePane({
  entity,
  entities,
  entityOptions,
  parentCandidates,
  edges,
  updateEntityAction,
  onNotesChange,
  onCollapse,
}: {
  entity: WorkspaceEntity;
  entities: WorkspaceEntity[];
  entityOptions: Array<{ id: string; label: string }>;
  parentCandidates: WorkspaceEntity[];
  edges: RelationshipEdge[];
  updateEntityAction: (formData: FormData) => void | Promise<void>;
  onNotesChange: () => void;
  onCollapse: () => void;
}) {
  const backlinks = getBacklinks(entity.id, edges, entities);
  const manualRelationships = getManualRelationships(entity.id, edges, entities);

  return (
    <form action={updateEntityAction} className="flex flex-1 overflow-hidden">
      <input type="hidden" name="entity_id" value={entity.id} />
      <input type="hidden" name="story_id" value={entity.story_id} />
      <div className="flex flex-1 flex-col gap-3 overflow-y-auto p-6">
        <div className="flex items-center justify-between gap-3">
          <input
            required
            name="label"
            defaultValue={entity.label}
            className="flex-1 bg-transparent text-xl font-medium text-slate-100 outline-none"
          />
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="submit"
              className="rounded-full border border-slate-600 px-4 py-1.5 text-sm text-slate-100 transition hover:border-slate-300"
            >
              Save
            </button>
            <button
              type="button"
              onClick={onCollapse}
              className="rounded-full px-2 py-1 text-slate-400 transition hover:text-slate-100"
              aria-label="Collapse"
            >
              ✕
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1">
          <MarkdownNoteEditor name="notes" defaultValue={entity.notes} entityOptions={entityOptions} height="100%" onChange={onNotesChange} />
        </div>
      </div>
      <div className="grid w-72 shrink-0 gap-4 overflow-y-auto border-l border-slate-800 bg-slate-900/40 p-4">
        <EntityPropertyFields
          type={entity.type}
          tags={entity.tags}
          color={entity.color}
          relevance={entity.relevance}
          scale={entity.scale}
          parentId={entity.parent_id}
          parentCandidates={parentCandidates}
        />
        {(backlinks.length > 0 || manualRelationships.length > 0) && (
          <div className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
            <span>Relationships</span>
            <ul className="grid gap-0.5 normal-case text-slate-300">
              {backlinks.map((source) => (
                <li key={`backlink-${source.id}`}>{source.label} — linked</li>
              ))}
              {manualRelationships.map((relationship, index) => (
                <li key={`manual-${index}`}>
                  {relationship.otherLabel} — {relationship.label} ({relationship.direction})
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </form>
  );
}
```

Note: the `min-h-0` on the flex-item wrapping each `MarkdownNoteEditor` is deliberate — a flex child needs `min-height: 0` to actually shrink/grow correctly inside a column flex container instead of overflowing based on content size, which is what lets `height="100%"` on the CodeMirror instance inside it resolve against the available space rather than blowing out the layout. This is the one piece of this component most likely to need a visual tweak once seen in an actual browser — flag it during manual verification (Task 8) rather than assuming it's pixel-perfect.

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/entity-workspace.tsx
git commit -m "Add EntityWorkspace: three-pane faux-fullscreen editor"
```

---

### Task 6: Wire the expand toggle into `create-entity-overlay.tsx`

**Files:**
- Modify: `src/components/create-entity-overlay.tsx`
- Modify: `src/app/app/page.tsx`

**Interfaces:**
- Consumes: `EntityWorkspace`, `type WorkspaceSelection` from `@/components/entity-workspace` (Task 5).

- [ ] **Step 1: Widen the `stories` prop and add `updateStoryAction`**

In `src/components/create-entity-overlay.tsx`, change:

```ts
type StoryOption = { id: string; name: string };
```

to:

```ts
type StoryOption = {
  id: string;
  name: string;
  theme: string;
  status: string;
  color: string;
  bloom_intensity: number;
  notes: string;
};
```

Add `updateStoryAction` to the props type:

```ts
type CreateEntityOverlayProps = {
  stories: StoryOption[];
  entities: EntityInitialValues[];
  edges: EdgeOption[];
  createEntityAction: (formData: FormData) => void | Promise<void>;
  updateEntityAction: (formData: FormData) => void | Promise<void>;
  updateStoryAction: (formData: FormData) => void | Promise<void>;
};
```

Add the import: `import EntityWorkspace from "@/components/entity-workspace";`

Update the component's destructured props: `export default function CreateEntityOverlay({ stories, entities, edges, createEntityAction, updateEntityAction, updateStoryAction }: CreateEntityOverlayProps) {`

- [ ] **Step 2: Add `expanded` state**

Add `const [expanded, setExpanded] = useState(false);` alongside the existing `open`/`editingId` state.

- [ ] **Step 3: Reset `expanded` on explicit close and on the "new entity" hotkey**

In the `onKeyDown` handler inside the `useEffect`, the Escape branch currently reads:

```ts
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        if (event.defaultPrevented) {
          return;
        }
        setOpen(false);
        setEditingId(null);
        return;
      }
```

Add `setExpanded(false);` alongside the other two setters in that branch. Further down, the "N" hotkey branch currently reads:

```ts
      event.preventDefault();
      setEditingId(null);
      setOpen(true);
    };
```

Add `setExpanded(false);` there too (a new entity always starts in the compact dialog, never the workspace).

Also update the ✕ close button's `onClick` (currently `() => { setOpen(false); setEditingId(null); }`) to also call `setExpanded(false)`.

Do **not** add `setExpanded(false)` to `onEditEvent` or `onOpenTarget` — per this plan's Global Constraints, switching which entity is being edited via a wiki-link click or a 3D-canvas click must leave `expanded` untouched so the workspace stays open across that switch.

- [ ] **Step 4: Enable the Maximize2 button and render `EntityWorkspace` when expanded**

Replace the disabled button:

```tsx
            {editingEntity && (
              <button
                type="button"
                disabled
                className="cursor-not-allowed rounded-full p-1.5 text-slate-600"
                aria-label="Open full editor (coming soon)"
                title="Open full editor — coming soon"
              >
                <Maximize2 className="h-4 w-4" aria-hidden />
              </button>
            )}
```

with:

```tsx
            {editingEntity && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="rounded-full p-1.5 text-slate-400 transition hover:text-slate-100"
                aria-label="Open full editor"
                title="Open full editor"
              >
                <Maximize2 className="h-4 w-4" aria-hidden />
              </button>
            )}
```

Then, right after the line `const editingEntity = editingId ? entities.find((entity) => entity.id === editingId) : undefined;` and before the `return (` that renders the compact dialog markup, insert:

```tsx
  if (expanded && editingEntity) {
    const editingStory = stories.find((story) => story.id === editingEntity.story_id);
    if (editingStory) {
      return (
        <EntityWorkspace
          key={editingId}
          story={editingStory}
          entities={entities.filter((entity) => entity.story_id === editingEntity.story_id)}
          edges={edges}
          initialSelection={{ kind: "entity", id: editingEntity.id }}
          updateEntityAction={updateEntityAction}
          updateStoryAction={updateStoryAction}
          onCollapse={() => setExpanded(false)}
        />
      );
    }
  }

```

(If `editingStory` isn't found — shouldn't happen in practice — this falls through to the existing compact dialog render below, which is a safe fallback.)

- [ ] **Step 5: Pass `updateStoryAction` and the full `stories` array from `page.tsx`**

In `src/app/app/page.tsx`, change:

```tsx
      <CreateEntityOverlay
        createEntityAction={createEntity}
        updateEntityAction={updateEntity}
        stories={stories.map((story) => ({ id: story.id, name: story.name }))}
        entities={entities}
        edges={edges}
      />
```

to:

```tsx
      <CreateEntityOverlay
        createEntityAction={createEntity}
        updateEntityAction={updateEntity}
        updateStoryAction={updateStory}
        stories={stories}
        entities={entities}
        edges={edges}
      />
```

(`updateStory` is already imported in this file — it's used by the `EditStoryOverlay` render just below this one.)

- [ ] **Step 6: Typecheck and run tests**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run`
Expected: all existing tests still pass.

- [ ] **Step 7: Commit**

```bash
git add src/components/create-entity-overlay.tsx src/app/app/page.tsx
git commit -m "Wire expand toggle into the entity edit dialog"
```

---

### Task 7: Wire the expand toggle into `edit-story-overlay.tsx`

**Files:**
- Modify: `src/components/edit-story-overlay.tsx`
- Modify: `src/app/app/page.tsx`

**Interfaces:**
- Consumes: `EntityWorkspace`, `type WorkspaceSelection` from `@/components/entity-workspace` (Task 5).

- [ ] **Step 1: Widen the `entities` prop type and add `updateEntityAction`**

In `src/components/edit-story-overlay.tsx`, change:

```ts
type EditStoryOverlayProps = {
  stories: StoryInitialValues[];
  entities: (ExportEntity & { story_id: string })[];
  edges: ExportEdge[];
  updateStoryAction: (formData: FormData) => void | Promise<void>;
};
```

to:

```ts
type EditStoryOverlayProps = {
  stories: StoryInitialValues[];
  entities: (ExportEntity & { story_id: string; color: string; scale: number })[];
  edges: ExportEdge[];
  updateStoryAction: (formData: FormData) => void | Promise<void>;
  updateEntityAction: (formData: FormData) => void | Promise<void>;
};
```

Add the import: `import EntityWorkspace from "@/components/entity-workspace";`

Update the component's destructured props: `export default function EditStoryOverlay({ stories, entities, edges, updateStoryAction, updateEntityAction }: EditStoryOverlayProps) {`

- [ ] **Step 2: Add `expanded` state and reset it on close**

Add `const [expanded, setExpanded] = useState(false);` alongside `editingId`.

In the `onKeyDown` handler's Escape branch (currently `if (event.key === "Escape") { if (event.defaultPrevented) { return; } setEditingId(null); }`), add `setExpanded(false);` alongside `setEditingId(null)`.

Update the ✕ close button's `onClick` (currently `() => setEditingId(null)`) to `() => { setEditingId(null); setExpanded(false); }`.

Do **not** add `setExpanded(false)` to `onOpenTarget` — switching which story is being edited via a 3D-canvas click should leave `expanded` untouched, same reasoning as Task 6.

- [ ] **Step 3: Enable the Maximize2 button and render `EntityWorkspace` when expanded**

Replace the disabled button:

```tsx
            <button
              type="button"
              disabled
              className="cursor-not-allowed rounded-full p-1.5 text-slate-600"
              aria-label="Open full editor (coming soon)"
              title="Open full editor — this will grow into the hub for the whole story"
            >
              <Maximize2 className="h-4 w-4" aria-hidden />
            </button>
```

with:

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

Then, right after the line `const storyEdges = edges.filter((edge) => storyEntityIds.has(edge.source_id) && storyEntityIds.has(edge.target_id));` and before the `return (` that renders the compact dialog markup, insert:

```tsx
  if (expanded) {
    return (
      <EntityWorkspace
        key={story.id}
        story={story}
        entities={storyEntities}
        edges={storyEdges}
        initialSelection={{ kind: "story" }}
        updateEntityAction={updateEntityAction}
        updateStoryAction={updateStoryAction}
        onCollapse={() => setExpanded(false)}
      />
    );
  }

```

- [ ] **Step 4: Pass `updateEntityAction` from `page.tsx`**

In `src/app/app/page.tsx`, change:

```tsx
      <EditStoryOverlay stories={stories} entities={entities} edges={edges} updateStoryAction={updateStory} />
```

to:

```tsx
      <EditStoryOverlay stories={stories} entities={entities} edges={edges} updateStoryAction={updateStory} updateEntityAction={updateEntity} />
```

(`updateEntity` is already imported and used by the `CreateEntityOverlay` render just above this one.)

- [ ] **Step 5: Typecheck and run tests**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run`
Expected: all existing tests still pass.

- [ ] **Step 6: Commit**

```bash
git add src/components/edit-story-overlay.tsx src/app/app/page.tsx
git commit -m "Wire expand toggle into the story edit dialog"
```

---

### Task 8: Final sweep

**Files:** none new — this is a verification-only task.

- [ ] **Step 1: Full project typecheck and test run**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run`
Expected: all tests pass, including the new `src/lib/entity-relationships.test.ts` (10 tests) alongside the existing suite (17 tests from before this plan).

- [ ] **Step 2: Confirm the compact dialogs still render every field they did before**

Run: `grep -n "EntityPropertyFields\|StoryPropertyFields" src/components/create-entity-form.tsx src/components/edit-story-overlay.tsx`
Expected: one match in each file (the JSX usage) — confirms the extraction actually replaced the inline fields rather than leaving them duplicated.

- [ ] **Step 3: End-to-end manual QA checklist (for the human — no browser automation tool is available this session)**

Compile this checklist for your human partner rather than attempting to run it:

1. Open an entity's compact edit dialog, click the (now-enabled) expand icon — confirm the three-pane workspace opens with that entity selected in the center.
2. Confirm the left pane lists the story at the top and all its entities below, with the current selection highlighted.
3. Click a different entity in the left pane — confirm center/right panes update to that entity's data, with no leftover fields from the previous one (name, notes, type, tags, color, relevance/scale, parent should all be fresh).
4. Type something in the notes editor, then click a different entity in the left pane — confirm a "Discard unsaved changes?" prompt appears; canceling keeps you on the current entity with your edit intact, confirming switches and discards it.
5. Click the story at the top of the left pane — confirm the center pane switches to the story's name/theme/notes and the right pane shows story properties (color/status/bloom), not entity properties, and no relationships section.
6. Click a `[[wiki-link]]` pill inside the workspace's editor — confirm it jumps to that entity within the workspace (stays expanded, doesn't collapse to the compact dialog).
7. Click the ✕ in the workspace — confirm it returns to the compact dialog (not fully closing the app's overlay state) — actually confirm what actually happens here matches expectations, since the compact dialog underneath may or may not still reflect the same entity; note any surprising behavior.
8. Click Save from within the workspace — confirm the save succeeds (page reloads, same as the compact dialog's existing save behavior) and the edited data persisted.
9. Check that the `MarkdownNoteEditor`'s height genuinely fills the available vertical space in the center pane rather than being cramped or overflowing — this is the one layout detail flagged during planning as needing a visual check.
10. Repeat the story-side entry point: open a story's compact dialog, click expand, confirm the workspace opens with the story selected (not an entity).

- [ ] **Step 4: Commit if anything was fixed during this sweep**

If Steps 1-2 required any fixes, commit them with a message describing what was fixed. If nothing needed fixing, no commit is needed for this task.
