# Character Editor Tabs, Toolbar & Beat Sheet Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give character entities a tabbed fullscreen editor (Notes / Beat Sheet / Character Data) with a shared markdown formatting toolbar, and fix the right panel's vertical stretch.

**Architecture:** Extend the existing `entity-workspace.tsx` 3-pane layout — no new routes, no new subsystem. A new `character_sheet` text column on `entities` (sibling of `notes`) backs the Character Data tab. A pure, framework-free command layer (`markdown-toolbar-commands.ts`) computes toolbar edits as plain string transforms, dispatched into CodeMirror by a thin `MarkdownToolbar` component. A pure chain-builder (`beat-sheet.ts`) orders the story's `plot` entities via existing "leads into" relationship edges, with a safe fallback to creation order; `BeatSheetView` renders that ordered list read-only, reusing `MarkdownNoteEditor` in read-only mode so beat text gets the same live-preview styling as everywhere else.

**Tech Stack:** Next.js (App Router, server actions), React 19, `@uiw/react-codemirror` / `@codemirror/state` / `@codemirror/view`, Supabase (Postgres + RLS), Tailwind CSS, `lucide-react` icons, Vitest.

## Global Constraints

- Tabs (Notes / Beat Sheet / Character Data) apply to `entity.type === "character"` only. Plot and note entities keep the single-editor layout (still gain the toolbar).
- No plain-text mention scanning — existing wiki-link backlinks + manual relationships remain the only "mentioned" signal.
- `character_sheet` is only templated (`## Role` / `## Motivation` / `## Arc` / `## Voice`) as the default value on **new** character creation — never retroactively applied to existing characters.
- Beat Sheet tab is read-only. Editing a beat happens by navigating to that plot entity directly.
- No new tables, no jsonb — `character_sheet` is a plain `text` column, same shape as `notes`.
- Editing a character through the **compact** dialog (`create-entity-form.tsx`, which has no Character Data field) must never wipe out that character's `character_sheet` — the server action must only touch that column when the submitting form actually included it.

---

### Task 1: `character_sheet` column, schema plumbing, and safe-write server action

**Files:**
- Create: `supabase/migrations/0004_entity_character_sheet.sql`
- Create: `src/lib/character-sheet-template.ts`
- Create: `src/lib/character-sheet-template.test.ts`
- Modify: `src/app/app/actions.ts:150-229` (`createEntity`, `updateEntity`)
- Modify: `src/app/app/page.tsx:32-40` (`EntityRecord` type), `page.tsx:80` (select string)
- Modify: `src/components/create-entity-form.tsx:23-34` (`EntityInitialValues`)
- Modify: `src/components/edit-story-overlay.tsx:24` (entities prop type)

**Interfaces:**
- Produces: `CHARACTER_SHEET_TEMPLATE: string`, `defaultCharacterSheet(type: string): string` from `src/lib/character-sheet-template.ts`, used by `createEntity` in this task and by no one else yet.
- Produces: every entity record flowing through the app (`EntityRecord`, `EntityInitialValues`, the `edit-story-overlay.tsx` entities prop, and — once Task 6 adds it to `WorkspaceEntity` — `entity-workspace.tsx`) now carries `character_sheet: string` and `created_at: string`.

- [ ] **Step 1: Write the migration**

```sql
-- supabase/migrations/0004_entity_character_sheet.sql
alter table public.entities
  add column character_sheet text not null default '';
```

- [ ] **Step 2: Write the failing test for the template helper**

```ts
// src/lib/character-sheet-template.test.ts
import { describe, expect, it } from "vitest";

import { CHARACTER_SHEET_TEMPLATE, defaultCharacterSheet } from "./character-sheet-template";

describe("defaultCharacterSheet", () => {
  it("returns the character sheet template for a character entity", () => {
    expect(defaultCharacterSheet("character")).toBe(CHARACTER_SHEET_TEMPLATE);
  });

  it("returns an empty string for non-character entity types", () => {
    expect(defaultCharacterSheet("plot")).toBe("");
    expect(defaultCharacterSheet("note")).toBe("");
  });
});
```

- [ ] **Step 3: Run it to confirm it fails**

Run: `npx vitest run src/lib/character-sheet-template.test.ts`
Expected: FAIL — `Cannot find module './character-sheet-template'`

- [ ] **Step 4: Write the template helper**

```ts
// src/lib/character-sheet-template.ts
export const CHARACTER_SHEET_TEMPLATE = `## Role

## Motivation

## Arc

## Voice
`;

export function defaultCharacterSheet(type: string): string {
  return type === "character" ? CHARACTER_SHEET_TEMPLATE : "";
}
```

- [ ] **Step 5: Run it to confirm it passes**

Run: `npx vitest run src/lib/character-sheet-template.test.ts`
Expected: PASS (2 tests)

- [ ] **Step 6: Wire `character_sheet` into `createEntity`**

In `src/app/app/actions.ts`, add the import near the top:

```ts
import { defaultCharacterSheet } from "@/lib/character-sheet-template";
```

In `createEntity` (currently `src/app/app/actions.ts:150-194`), add the default and include it in the insert:

```ts
export async function createEntity(formData: FormData) {
  const { supabase, user } = await requireUser();

  const storyId = asString(formData.get("story_id"));
  const type = coerceType(asString(formData.get("type")));
  const label = asString(formData.get("label"));
  const notes = asString(formData.get("notes"));
  const characterSheet = defaultCharacterSheet(type);
  const tags = asString(formData.get("tags"))
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  const color = asString(formData.get("color")) || "#6aa3ff";
  const parentId = asString(formData.get("parent_id")) || null;
  const relevance = coerceUnitInterval(asString(formData.get("relevance")), 0.5);
  const scale = coerceUnitInterval(asString(formData.get("scale")), 0.5);

  if (!storyId || !label) {
    fail("Story and entity name are required.");
  }

  const { data: created, error } = await supabase
    .from("entities")
    .insert({
      user_id: user.id,
      story_id: storyId,
      type,
      label,
      notes,
      character_sheet: characterSheet,
      tags,
      color,
      parent_id: parentId,
      relevance,
      scale,
    })
    .select("id")
    .single();

  if (error) {
    fail(`Could not create entity: ${error.message}`);
  }

  await syncWikiLinks(supabase, created.id, storyId, notes);

  redirect("/app?message=Entity%20created.");
}
```

- [ ] **Step 7: Wire `character_sheet` into `updateEntity` without clobbering it when the field is absent**

The compact edit dialog (`create-entity-form.tsx`) has no Character Data field, so it never submits `character_sheet`. If `updateEntity` blindly wrote `asString(formData.get("character_sheet"))` (which returns `""` for a missing field), saving a character through the compact dialog would silently erase their Character Data. Only include the column in the update payload when the form actually sent it:

Replace `updateEntity` (currently `src/app/app/actions.ts:196-229`) with:

```ts
export async function updateEntity(formData: FormData) {
  const { supabase } = await requireUser();

  const entityId = asString(formData.get("entity_id"));
  const storyId = asString(formData.get("story_id"));
  const type = coerceType(asString(formData.get("type")));
  const label = asString(formData.get("label"));
  const notes = asString(formData.get("notes"));
  const characterSheetRaw = formData.get("character_sheet");
  const tags = asString(formData.get("tags"))
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
  const color = asString(formData.get("color")) || "#6aa3ff";
  const parentId = asString(formData.get("parent_id")) || null;
  const relevance = coerceUnitInterval(asString(formData.get("relevance")), 0.5);
  const scale = coerceUnitInterval(asString(formData.get("scale")), 0.5);

  if (!entityId || !storyId || !label) {
    fail("Missing entity id, story, or name.");
  }

  const update: Record<string, unknown> = { type, label, notes, tags, color, parent_id: parentId, relevance, scale };
  if (characterSheetRaw !== null) {
    update.character_sheet = asString(characterSheetRaw);
  }

  const { error } = await supabase.from("entities").update(update).eq("id", entityId);

  if (error) {
    fail(`Could not update entity: ${error.message}`);
  }

  await syncWikiLinks(supabase, entityId, storyId, notes);

  redirect("/app?message=Entity%20updated.");
}
```

- [ ] **Step 8: Thread `character_sheet` and `created_at` through the read path and prop types**

In `src/app/app/page.tsx`, add both fields to `EntityRecord` (currently lines 32-40ish, add after `notes`):

```ts
type EntityRecord = {
  id: string;
  story_id: string;
  parent_id: string | null;
  type: string;
  label: string;
  notes: string;
  character_sheet: string;
  created_at: string;
  tags: string[];
  status: string;
  color: string;
  relevance: number;
  scale: number;
  updated_at: string;
};
```

Update the select string (`page.tsx:80`):

```ts
  .select("id, story_id, parent_id, type, label, notes, character_sheet, created_at, tags, status, color, relevance, scale, updated_at")
```

In `src/components/create-entity-form.tsx`, add both fields to `EntityInitialValues` (currently lines 23-34):

```ts
export type EntityInitialValues = {
  id: string;
  story_id: string;
  type: string;
  label: string;
  notes: string;
  character_sheet: string;
  created_at: string;
  tags: string[];
  color: string;
  parent_id: string | null;
  relevance: number;
  scale: number;
};
```

In `src/components/edit-story-overlay.tsx`, extend the entities prop type (currently line 24):

```ts
  entities: (ExportEntity & { story_id: string; color: string; scale: number; character_sheet: string; created_at: string })[];
```

- [ ] **Step 9: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors. (`entity-workspace.tsx`'s `WorkspaceEntity` type doesn't require these fields yet, so the extra fields on the objects passed into it are just ignored by structural typing — no error there until Task 6 adds them as required.)

- [ ] **Step 10: Run the full test suite**

Run: `npx vitest run`
Expected: PASS (all existing tests plus the 2 new ones)

- [ ] **Step 11: Commit**

```bash
git add supabase/migrations/0004_entity_character_sheet.sql src/lib/character-sheet-template.ts src/lib/character-sheet-template.test.ts src/app/app/actions.ts src/app/app/page.tsx src/components/create-entity-form.tsx src/components/edit-story-overlay.tsx
git commit -m "Add entities.character_sheet column and thread it through read/write paths"
```

---

### Task 2: Pure markdown toolbar command logic

**Files:**
- Create: `src/lib/markdown-toolbar-commands.ts`
- Create: `src/lib/markdown-toolbar-commands.test.ts`

**Interfaces:**
- Produces: `TextSelection = { from: number; to: number }`, `TextEdit = { text: string; selection: TextSelection }`, and functions `toggleWrap(doc: string, sel: TextSelection, marker: string, placeholder: string): TextEdit`, `toggleLinePrefix(doc: string, sel: TextSelection, prefix: string): TextEdit`, `insertLink(doc: string, sel: TextSelection): TextEdit`, `insertWikiLink(doc: string, sel: TextSelection): TextEdit` — consumed by `MarkdownToolbar` in Task 3.

- [ ] **Step 1: Write the failing tests**

```ts
// src/lib/markdown-toolbar-commands.test.ts
import { describe, expect, it } from "vitest";

import { insertLink, insertWikiLink, toggleLinePrefix, toggleWrap } from "./markdown-toolbar-commands";

describe("toggleWrap", () => {
  it("wraps a selection with the marker", () => {
    const result = toggleWrap("hello world", { from: 0, to: 5 }, "**", "bold");
    expect(result.text).toBe("**hello** world");
    expect(result.selection).toEqual({ from: 2, to: 7 });
  });

  it("inserts a placeholder and selects it when nothing is selected", () => {
    const result = toggleWrap("", { from: 0, to: 0 }, "**", "bold");
    expect(result.text).toBe("**bold**");
    expect(result.selection).toEqual({ from: 2, to: 6 });
  });

  it("unwraps an already-wrapped selection", () => {
    const result = toggleWrap("**hello** world", { from: 2, to: 7 }, "**", "bold");
    expect(result.text).toBe("hello world");
    expect(result.selection).toEqual({ from: 0, to: 5 });
  });
});

describe("toggleLinePrefix", () => {
  it("adds a prefix to the current line", () => {
    const result = toggleLinePrefix("hello", { from: 2, to: 2 }, "# ");
    expect(result.text).toBe("# hello");
    expect(result.selection).toEqual({ from: 4, to: 4 });
  });

  it("removes the prefix when already present", () => {
    const result = toggleLinePrefix("# hello", { from: 4, to: 4 }, "# ");
    expect(result.text).toBe("hello");
    expect(result.selection).toEqual({ from: 2, to: 2 });
  });

  it("applies the prefix to every line touched by a multi-line selection", () => {
    const result = toggleLinePrefix("one\ntwo\nthree", { from: 0, to: 7 }, "- ");
    expect(result.text).toBe("- one\n- two\nthree");
  });
});

describe("insertLink", () => {
  it("wraps the selection as link text and selects the url placeholder", () => {
    const result = insertLink("see here", { from: 4, to: 8 });
    expect(result.text).toBe("see [here](url)");
    expect(result.selection).toEqual({ from: 11, to: 14 });
  });

  it("uses a placeholder label when nothing is selected", () => {
    const result = insertLink("", { from: 0, to: 0 });
    expect(result.text).toBe("[text](url)");
  });
});

describe("insertWikiLink", () => {
  it("wraps the selection in double brackets and selects the label", () => {
    const result = insertWikiLink("Elle Voss", { from: 0, to: 9 });
    expect(result.text).toBe("[[Elle Voss]]");
    expect(result.selection).toEqual({ from: 2, to: 11 });
  });

  it("uses a placeholder label when nothing is selected", () => {
    const result = insertWikiLink("", { from: 0, to: 0 });
    expect(result.text).toBe("[[label]]");
  });
});
```

- [ ] **Step 2: Run to confirm failure**

Run: `npx vitest run src/lib/markdown-toolbar-commands.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement**

```ts
// src/lib/markdown-toolbar-commands.ts
export type TextSelection = { from: number; to: number };
export type TextEdit = { text: string; selection: TextSelection };

export function toggleWrap(doc: string, sel: TextSelection, marker: string, placeholder: string): TextEdit {
  const hasSelection = sel.to > sel.from;
  const selected = doc.slice(sel.from, sel.to);
  const before = doc.slice(Math.max(0, sel.from - marker.length), sel.from);
  const after = doc.slice(sel.to, sel.to + marker.length);

  if (hasSelection && before === marker && after === marker) {
    const text = doc.slice(0, sel.from - marker.length) + selected + doc.slice(sel.to + marker.length);
    return { text, selection: { from: sel.from - marker.length, to: sel.to - marker.length } };
  }

  const insertText = hasSelection ? selected : placeholder;
  const text = doc.slice(0, sel.from) + marker + insertText + marker + doc.slice(sel.to);
  const from = sel.from + marker.length;
  return { text, selection: { from, to: from + insertText.length } };
}

export function toggleLinePrefix(doc: string, sel: TextSelection, prefix: string): TextEdit {
  const blockStart = doc.lastIndexOf("\n", sel.from - 1) + 1;
  const searchFrom = Math.max(sel.to - 1, sel.from);
  const nextBreak = doc.indexOf("\n", searchFrom);
  const blockEnd = nextBreak === -1 ? doc.length : nextBreak;

  const block = doc.slice(blockStart, blockEnd);
  const lines = block.split("\n");
  const allPrefixed = lines.every((line) => line.startsWith(prefix));
  const newLines = lines.map((line) => (allPrefixed ? line.slice(prefix.length) : prefix + line));
  const newBlock = newLines.join("\n");

  const text = doc.slice(0, blockStart) + newBlock + doc.slice(blockEnd);
  const firstLineDelta = allPrefixed ? -prefix.length : prefix.length;
  const totalDelta = newBlock.length - block.length;

  return {
    text,
    selection: {
      from: Math.max(blockStart, sel.from + firstLineDelta),
      to: sel.to + totalDelta,
    },
  };
}

export function insertLink(doc: string, sel: TextSelection): TextEdit {
  const label = doc.slice(sel.from, sel.to) || "text";
  const insertText = `[${label}](url)`;
  const text = doc.slice(0, sel.from) + insertText + doc.slice(sel.to);
  const urlStart = sel.from + label.length + 3;
  return { text, selection: { from: urlStart, to: urlStart + 3 } };
}

export function insertWikiLink(doc: string, sel: TextSelection): TextEdit {
  const label = doc.slice(sel.from, sel.to) || "label";
  const insertText = `[[${label}]]`;
  const text = doc.slice(0, sel.from) + insertText + doc.slice(sel.to);
  const labelStart = sel.from + 2;
  return { text, selection: { from: labelStart, to: labelStart + label.length } };
}
```

- [ ] **Step 4: Run to confirm pass**

Run: `npx vitest run src/lib/markdown-toolbar-commands.test.ts`
Expected: PASS (10 tests)

- [ ] **Step 5: Commit**

```bash
git add src/lib/markdown-toolbar-commands.ts src/lib/markdown-toolbar-commands.test.ts
git commit -m "Add pure markdown toolbar command logic"
```

---

### Task 3: `MarkdownToolbar` component + `MarkdownNoteEditor` ref/readOnly/label support

**Files:**
- Create: `src/components/markdown-toolbar.tsx`
- Modify: `src/components/markdown-note-editor.tsx` (full file, currently 69 lines)

**Interfaces:**
- Consumes: `toggleWrap`, `toggleLinePrefix`, `insertLink`, `insertWikiLink`, `TextSelection` from Task 2's `src/lib/markdown-toolbar-commands.ts`.
- Produces: `<MarkdownToolbar viewRef={RefObject<EditorView | null>} />` (default export from `src/components/markdown-toolbar.tsx`).
- Produces: `MarkdownNoteEditor` gains three new optional props — `onCreateEditor?: (view: EditorView) => void`, `readOnly?: boolean`, `label?: string | false` (default `"Notes"`, `false` renders no label) — consumed by Task 4 (Notes/Character Data tabs) and Task 6 (`BeatSheetView`, read-only + no label).

- [ ] **Step 1: Add ref/readOnly/label support to `MarkdownNoteEditor`**

Replace the full contents of `src/components/markdown-note-editor.tsx`:

```tsx
"use client";

import CodeMirror from "@uiw/react-codemirror";
import { autocompletion } from "@codemirror/autocomplete";
import { markdown } from "@codemirror/lang-markdown";
import { EditorView } from "@codemirror/view";
import { useMemo, useState } from "react";

import { EDIT_ENTITY_EVENT } from "@/components/create-entity-overlay";
import { createLivePreviewExtension, wikiLinkCompletionSource, type WikiLinkTarget } from "@/lib/markdown-live-preview";

export type { WikiLinkTarget };

type MarkdownNoteEditorProps = {
  name: string;
  defaultValue: string;
  entityOptions: WikiLinkTarget[];
  onChange?: (value: string) => void;
  height?: string;
  onNavigateEntity?: (entityId: string) => void;
  onCreateEditor?: (view: EditorView) => void;
  readOnly?: boolean;
  label?: string | false;
};

export default function MarkdownNoteEditor({
  name,
  defaultValue,
  entityOptions,
  onChange,
  height = "200px",
  onNavigateEntity,
  onCreateEditor,
  readOnly = false,
  label = "Notes",
}: MarkdownNoteEditorProps) {
  const [value, setValue] = useState(defaultValue);

  const extensions = useMemo(
    () => [
      markdown(),
      EditorView.lineWrapping,
      autocompletion({ override: [wikiLinkCompletionSource(entityOptions)] }),
      ...createLivePreviewExtension(entityOptions, (entityId) => {
        if (onNavigateEntity) {
          onNavigateEntity(entityId);
        } else {
          window.dispatchEvent(new CustomEvent(EDIT_ENTITY_EVENT, { detail: { entityId } }));
        }
      }),
    ],
    // entityOptions is derived fresh from server data each render; re-creating
    // extensions when its identity changes is correct, not wasteful -- CM6
    // extensions are cheap to rebuild and this only happens on real data changes.
    [entityOptions, onNavigateEntity],
  );

  return (
    <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
      {label !== false && label}
      <div className="overflow-hidden rounded-lg border border-slate-700 bg-slate-950/60 normal-case text-slate-100">
        <CodeMirror
          value={value}
          height={height}
          theme="dark"
          readOnly={readOnly}
          basicSetup={{ lineNumbers: false, foldGutter: false }}
          extensions={extensions}
          onCreateEditor={onCreateEditor}
          onChange={(nextValue) => {
            setValue(nextValue);
            onChange?.(nextValue);
          }}
        />
      </div>
      <input type="hidden" name={name} value={value} />
    </label>
  );
}
```

- [ ] **Step 2: Create `MarkdownToolbar`**

```tsx
// src/components/markdown-toolbar.tsx
"use client";

import type { EditorView } from "@codemirror/view";
import { EditorSelection } from "@codemirror/state";
import { Bold, Brackets, Heading1, Heading2, Heading3, Italic, Link, List, ListOrdered, Quote } from "lucide-react";
import type { RefObject } from "react";

import {
  insertLink,
  insertWikiLink,
  toggleLinePrefix,
  toggleWrap,
  type TextEdit,
  type TextSelection,
} from "@/lib/markdown-toolbar-commands";

type MarkdownToolbarProps = {
  viewRef: RefObject<EditorView | null>;
};

const BUTTONS: Array<{ label: string; icon: typeof Bold; apply: (doc: string, sel: TextSelection) => TextEdit }> = [
  { label: "Bold", icon: Bold, apply: (doc, sel) => toggleWrap(doc, sel, "**", "bold") },
  { label: "Italic", icon: Italic, apply: (doc, sel) => toggleWrap(doc, sel, "*", "italic") },
  { label: "Heading 1", icon: Heading1, apply: (doc, sel) => toggleLinePrefix(doc, sel, "# ") },
  { label: "Heading 2", icon: Heading2, apply: (doc, sel) => toggleLinePrefix(doc, sel, "## ") },
  { label: "Heading 3", icon: Heading3, apply: (doc, sel) => toggleLinePrefix(doc, sel, "### ") },
  { label: "Bullet list", icon: List, apply: (doc, sel) => toggleLinePrefix(doc, sel, "- ") },
  { label: "Numbered list", icon: ListOrdered, apply: (doc, sel) => toggleLinePrefix(doc, sel, "1. ") },
  { label: "Blockquote", icon: Quote, apply: (doc, sel) => toggleLinePrefix(doc, sel, "> ") },
  { label: "Link", icon: Link, apply: (doc, sel) => insertLink(doc, sel) },
  { label: "Wiki-link", icon: Brackets, apply: (doc, sel) => insertWikiLink(doc, sel) },
];

export default function MarkdownToolbar({ viewRef }: MarkdownToolbarProps) {
  return (
    <div className="flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-slate-900/60 p-1">
      {BUTTONS.map(({ label, icon: Icon, apply }) => (
        <button
          key={label}
          type="button"
          aria-label={label}
          title={label}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            const view = viewRef.current;
            if (!view) {
              return;
            }
            const doc = view.state.doc.toString();
            const sel = view.state.selection.main;
            const edit = apply(doc, { from: sel.from, to: sel.to });
            view.dispatch({
              changes: { from: 0, to: doc.length, insert: edit.text },
              selection: EditorSelection.single(edit.selection.from, edit.selection.to),
            });
            view.focus();
          }}
          className="rounded-md p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-slate-100"
        >
          <Icon className="h-4 w-4" aria-hidden />
        </button>
      ))}
    </div>
  );
}
```

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors. (Nothing calls `MarkdownToolbar` yet, but it must compile standalone.)

- [ ] **Step 4: Run the full test suite (no new tests in this task, confirm nothing broke)**

Run: `npx vitest run`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/components/markdown-toolbar.tsx src/components/markdown-note-editor.tsx
git commit -m "Add MarkdownToolbar and give MarkdownNoteEditor ref/readOnly/label support"
```

---

### Task 4: Wire the toolbar into the plain (non-character) entity editor

**Files:**
- Modify: `src/components/entity-workspace.tsx:288-297` (the `type !== "character"` notes editor inside `EntityWorkspacePane`)

**Interfaces:**
- Consumes: `MarkdownToolbar` (Task 3), `MarkdownNoteEditor`'s `onCreateEditor` prop (Task 3).

- [ ] **Step 1: Add the toolbar above the notes editor**

In `src/components/entity-workspace.tsx`, add the import:

```ts
import MarkdownToolbar from "@/components/markdown-toolbar";
```

and `useRef` to the existing React import (`entity-workspace.tsx:3`):

```ts
import { useMemo, useRef, useState } from "react";
```

and import `EditorView`'s type for the ref:

```ts
import type { EditorView } from "@codemirror/view";
```

Inside `EntityWorkspacePane` (currently starting at `entity-workspace.tsx:233`), add a ref right after the existing `backlinks`/`manualRelationships` lines (`entity-workspace.tsx:256-257`):

```ts
  const notesViewRef = useRef<EditorView | null>(null);
```

Replace the notes editor block (currently `entity-workspace.tsx:288-297`):

```tsx
        <div className="flex min-h-0 flex-1 flex-col gap-2">
          <MarkdownToolbar viewRef={notesViewRef} />
          <div className="min-h-0 flex-1">
            <MarkdownNoteEditor
              name="notes"
              defaultValue={entity.notes}
              entityOptions={entityOptions}
              height="100%"
              onChange={onNotesChange}
              onNavigateEntity={onNavigateEntity}
              onCreateEditor={(view) => {
                notesViewRef.current = view;
              }}
            />
          </div>
        </div>
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors

- [ ] **Step 3: Manual verification in the browser**

Start the dev server if it isn't already running (`npm run dev`), sign in, open a **plot** or **note** entity (not a character — Task 5 adds tabs for those) in the fullscreen workspace. Confirm:
- The toolbar renders above the editor with 10 buttons.
- Selecting text and clicking Bold wraps it in `**`; clicking Bold again on the same (now-wrapped) selection unwraps it.
- Clicking Heading 1 on an empty line inserts `# ` at the line start.
- Clicking Wiki-link with text selected wraps it in `[[ ]]`.

- [ ] **Step 4: Commit**

```bash
git add src/components/entity-workspace.tsx
git commit -m "Wire MarkdownToolbar into the plot/note entity editor"
```

---

### Task 5: Character tabs (Notes / Beat Sheet / Character Data) skeleton

**Files:**
- Modify: `src/components/entity-workspace.tsx` (`WorkspaceEntity` type, `EntityWorkspacePane`)

**Interfaces:**
- Consumes: `entity.character_sheet: string`, `entity.created_at: string` (Task 1), `MarkdownToolbar` (Task 3), `MarkdownNoteEditor`'s `label` prop (Task 3).
- Produces: `EntityWorkspacePane` now branches on `entity.type === "character"`; the Beat Sheet tab body is a placeholder (`<p>Beat sheet coming next.</p>`) until Task 6 replaces it with `BeatSheetView`. Both Notes and Character Data editors stay mounted at all times (CSS `hidden` toggles visibility) so switching tabs never discards an unsaved edit in either field — only switching entities or collapsing the workspace does, via the existing `notesDirty` guard.

- [ ] **Step 1: Add `character_sheet` and `created_at` to `WorkspaceEntity`**

In `src/components/entity-workspace.tsx`, update the type (currently lines 10-21):

```ts
type WorkspaceEntity = {
  id: string;
  story_id: string;
  type: string;
  label: string;
  notes: string;
  character_sheet: string;
  created_at: string;
  tags: string[];
  color: string;
  parent_id: string | null;
  relevance: number;
  scale: number;
};
```

- [ ] **Step 2: Type-check to confirm the callers already satisfy the new fields**

Run: `npx tsc --noEmit`
Expected: no errors (Task 1 already added `character_sheet`/`created_at` to `EntityInitialValues` and the `edit-story-overlay.tsx` entities prop type, which are the two callers passing entities into `EntityWorkspace`).

- [ ] **Step 3: Add tab state and a second editor ref**

In `EntityWorkspacePane` (`entity-workspace.tsx`, starting line 233), after the `notesViewRef` line added in Task 4, add:

```ts
  const characterSheetViewRef = useRef<EditorView | null>(null);
  const [activeTab, setActiveTab] = useState<"notes" | "beats" | "character">("notes");
  const isCharacter = entity.type === "character";
```

- [ ] **Step 4: Add the tab strip and branch the editor area**

Replace the block from the title row's closing `</div>` through the notes editor block (i.e. everything between the title `<div className="flex items-center justify-between gap-3">...</div>` and the right panel `<div className="grid w-72...">`, currently `entity-workspace.tsx:264-298` including the Task 4 toolbar edit) with:

```tsx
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

        {isCharacter && (
          <div className="flex gap-1 border-b border-slate-800">
            {([
              ["notes", "Notes"],
              ["beats", "Beat Sheet"],
              ["character", "Character Data"],
            ] as const).map(([tab, tabLabel]) => (
              <button
                key={tab}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-1.5 text-xs uppercase tracking-[0.14em] transition ${
                  activeTab === tab
                    ? "border-b-2 border-cyan-300 text-slate-100"
                    : "text-slate-500 hover:text-slate-300"
                }`}
              >
                {tabLabel}
              </button>
            ))}
          </div>
        )}

        <div className={`flex min-h-0 flex-1 flex-col gap-2 ${isCharacter && activeTab !== "notes" ? "hidden" : ""}`}>
          <MarkdownToolbar viewRef={notesViewRef} />
          <div className="min-h-0 flex-1">
            <MarkdownNoteEditor
              name="notes"
              defaultValue={entity.notes}
              entityOptions={entityOptions}
              height="100%"
              label={isCharacter ? false : "Notes"}
              onChange={onNotesChange}
              onNavigateEntity={onNavigateEntity}
              onCreateEditor={(view) => {
                notesViewRef.current = view;
              }}
            />
          </div>
        </div>

        {isCharacter && (
          <div className={`flex min-h-0 flex-1 flex-col gap-2 ${activeTab !== "character" ? "hidden" : ""}`}>
            <MarkdownToolbar viewRef={characterSheetViewRef} />
            <div className="min-h-0 flex-1">
              <MarkdownNoteEditor
                name="character_sheet"
                defaultValue={entity.character_sheet}
                entityOptions={entityOptions}
                height="100%"
                label={false}
                onChange={onNotesChange}
                onNavigateEntity={onNavigateEntity}
                onCreateEditor={(view) => {
                  characterSheetViewRef.current = view;
                }}
              />
            </div>
          </div>
        )}

        {isCharacter && activeTab === "beats" && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <p className="text-sm text-slate-500">Beat sheet coming next.</p>
          </div>
        )}
```

Note: `label={isCharacter ? false : "Notes"}` hides the redundant "Notes" text above the Notes tab's editor (the tab button itself already says "Notes") while keeping it for non-character entities, which have no tab strip.

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors

- [ ] **Step 6: Manual verification in the browser**

Open a character entity (e.g. Elle Voss) in the fullscreen workspace. Confirm:
- Three tabs render: Notes, Beat Sheet, Character Data.
- Notes tab is active by default and shows existing notes content with the toolbar above it.
- Switching to Character Data shows an empty editor (or the template, for a newly-created character) with its own toolbar.
- Type something in Character Data, switch to Notes, switch back to Character Data — the typed text is still there (proves it isn't unmounted on tab switch).
- Beat Sheet tab shows the placeholder text.
- Open a plot or note entity — no tab strip appears, single editor as before (Task 4 behavior unchanged).

- [ ] **Step 7: Commit**

```bash
git add src/components/entity-workspace.tsx
git commit -m "Add Notes/Beat Sheet/Character Data tabs for character entities"
```

---

### Task 6: Beat sheet chain-builder + `BeatSheetView`

**Files:**
- Create: `src/lib/beat-sheet.ts`
- Create: `src/lib/beat-sheet.test.ts`
- Create: `src/components/beat-sheet-view.tsx`
- Modify: `src/components/entity-workspace.tsx` (swap the Beat Sheet placeholder for `BeatSheetView`)

**Interfaces:**
- Produces: `LEADS_INTO_LABEL: string`, `BeatEntity = { id: string; label: string; notes: string }`, `buildBeatSheet(plotEntities: BeatEntity[], edges: RelationshipEdge[]): BeatEntity[]` from `src/lib/beat-sheet.ts` — consumed by `BeatSheetView`.
- Consumes: `RelationshipEdge` type from `src/lib/entity-relationships.ts` (already exists: `{ source_id: string; target_id: string; label: string | null }`).
- Produces: `<BeatSheetView storyId={string} entities={WorkspaceEntity[]} edges={RelationshipEdge[]} entityOptions={Array<{id:string;label:string}>} />` (default export from `src/components/beat-sheet-view.tsx`) — consumed by `entity-workspace.tsx`.

- [ ] **Step 1: Write the failing tests for the chain builder**

```ts
// src/lib/beat-sheet.test.ts
import { describe, expect, it } from "vitest";

import { buildBeatSheet } from "./beat-sheet";

const actOne = { id: "1", label: "Act I", notes: "opening" };
const actTwo = { id: "2", label: "Act II", notes: "middle" };
const actThree = { id: "3", label: "Act III", notes: "end" };

describe("buildBeatSheet", () => {
  it("orders a clean chain by following leads-into edges", () => {
    const edges = [
      { source_id: "1", target_id: "2", label: "leads into" },
      { source_id: "2", target_id: "3", label: "leads into" },
    ];
    expect(buildBeatSheet([actThree, actOne, actTwo], edges)).toEqual([actOne, actTwo, actThree]);
  });

  it("falls back to input order when there are no leads-into edges", () => {
    expect(buildBeatSheet([actOne, actTwo, actThree], [])).toEqual([actOne, actTwo, actThree]);
  });

  it("falls back to input order on a branch (one beat leads into two others)", () => {
    const edges = [
      { source_id: "1", target_id: "2", label: "leads into" },
      { source_id: "1", target_id: "3", label: "leads into" },
    ];
    expect(buildBeatSheet([actOne, actTwo, actThree], edges)).toEqual([actOne, actTwo, actThree]);
  });

  it("falls back to input order on a cycle", () => {
    const edges = [
      { source_id: "1", target_id: "2", label: "leads into" },
      { source_id: "2", target_id: "1", label: "leads into" },
    ];
    expect(buildBeatSheet([actOne, actTwo], edges)).toEqual([actOne, actTwo]);
  });

  it("falls back to input order when a beat has no leads-into edge at all", () => {
    const edges = [{ source_id: "1", target_id: "2", label: "leads into" }];
    expect(buildBeatSheet([actOne, actTwo, actThree], edges)).toEqual([actOne, actTwo, actThree]);
  });

  it("ignores edges with a different label", () => {
    const edges = [{ source_id: "1", target_id: "2", label: "mentors" }];
    expect(buildBeatSheet([actOne, actTwo], edges)).toEqual([actOne, actTwo]);
  });

  it("handles a single beat with no edges", () => {
    expect(buildBeatSheet([actOne], [])).toEqual([actOne]);
  });

  it("handles an empty list", () => {
    expect(buildBeatSheet([], [])).toEqual([]);
  });
});
```

- [ ] **Step 2: Run to confirm failure**

Run: `npx vitest run src/lib/beat-sheet.test.ts`
Expected: FAIL — module not found

- [ ] **Step 3: Implement the chain builder**

```ts
// src/lib/beat-sheet.ts
import type { RelationshipEdge } from "./entity-relationships";

export const LEADS_INTO_LABEL = "leads into";

export type BeatEntity = { id: string; label: string; notes: string };

export function buildBeatSheet(plotEntities: BeatEntity[], edges: RelationshipEdge[]): BeatEntity[] {
  const idSet = new Set(plotEntities.map((entity) => entity.id));
  const chainEdges = edges.filter(
    (edge) => edge.label?.trim().toLowerCase() === LEADS_INTO_LABEL && idSet.has(edge.source_id) && idSet.has(edge.target_id),
  );

  const nextById = new Map<string, string>();
  const hasIncoming = new Set<string>();
  for (const edge of chainEdges) {
    if (nextById.has(edge.source_id)) {
      // More than one outgoing "leads into" edge from the same beat -- not
      // a clean chain, fall back below rather than guessing which branch.
      return plotEntities;
    }
    nextById.set(edge.source_id, edge.target_id);
    hasIncoming.add(edge.target_id);
  }

  const heads = plotEntities.filter((entity) => !hasIncoming.has(entity.id));
  if (heads.length !== 1) {
    return plotEntities;
  }

  const byId = new Map(plotEntities.map((entity) => [entity.id, entity]));
  const ordered: BeatEntity[] = [];
  const visited = new Set<string>();
  let current: string | undefined = heads[0].id;

  while (current !== undefined && !visited.has(current)) {
    visited.add(current);
    const entity = byId.get(current);
    if (!entity) {
      break;
    }
    ordered.push(entity);
    current = nextById.get(current);
  }

  if (ordered.length !== plotEntities.length) {
    // A cycle, or a beat unreachable from the single head -- fall back
    // rather than silently dropping beats from the view.
    return plotEntities;
  }

  return ordered;
}
```

- [ ] **Step 4: Run to confirm pass**

Run: `npx vitest run src/lib/beat-sheet.test.ts`
Expected: PASS (8 tests)

- [ ] **Step 5: Build `BeatSheetView`**

```tsx
// src/components/beat-sheet-view.tsx
"use client";

import MarkdownNoteEditor, { type WikiLinkTarget } from "@/components/markdown-note-editor";
import { buildBeatSheet } from "@/lib/beat-sheet";
import type { RelationshipEdge } from "@/lib/entity-relationships";

type BeatSheetEntity = { id: string; story_id: string; type: string; label: string; notes: string; created_at: string };

type BeatSheetViewProps = {
  storyId: string;
  entities: BeatSheetEntity[];
  edges: RelationshipEdge[];
  entityOptions: WikiLinkTarget[];
};

export default function BeatSheetView({ storyId, entities, edges, entityOptions }: BeatSheetViewProps) {
  const plotEntities = entities
    .filter((entity) => entity.story_id === storyId && entity.type === "plot")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  const ordered = buildBeatSheet(plotEntities, edges);

  if (ordered.length === 0) {
    return <p className="text-sm text-slate-500">No plot beats yet for this story.</p>;
  }

  return (
    <div className="grid gap-4">
      {ordered.map((beat, index) => (
        <div key={beat.id} className="grid gap-1">
          <h3 className="text-xs uppercase tracking-[0.14em] text-slate-400">
            {index + 1}. {beat.label}
          </h3>
          <MarkdownNoteEditor
            name={`beat_${beat.id}`}
            defaultValue={beat.notes}
            entityOptions={entityOptions}
            readOnly
            label={false}
          />
        </div>
      ))}
    </div>
  );
}
```

- [ ] **Step 6: Swap the placeholder for `BeatSheetView` in `entity-workspace.tsx`**

Add the import:

```ts
import BeatSheetView from "@/components/beat-sheet-view";
```

Replace the Task 5 placeholder block:

```tsx
        {isCharacter && activeTab === "beats" && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <p className="text-sm text-slate-500">Beat sheet coming next.</p>
          </div>
        )}
```

with:

```tsx
        {isCharacter && activeTab === "beats" && (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <BeatSheetView storyId={entity.story_id} entities={entities} edges={edges} entityOptions={entityOptions} />
          </div>
        )}
```

- [ ] **Step 7: Type-check**

Run: `npx tsc --noEmit`
Expected: no errors

- [ ] **Step 8: Run the full test suite**

Run: `npx vitest run`
Expected: PASS (all existing tests plus the 8 new beat-sheet tests)

- [ ] **Step 9: Manual verification in the browser**

Open the LTTC-1 story's Elle Voss entity, switch to the Beat Sheet tab. Confirm:
- Act I -- The Anomaly, Act II -- The Lattice and the Team, Act III -- The Bridge render in that order (they're chained by "leads into" edges per the earlier manual inspection of this data).
- Each beat's notes render with live-preview styling (headings/bold/wiki-links styled, not raw markup) and are not editable (typing does nothing).
- Clicking a `[[wiki-link]]` inside a beat's notes (if any resolve to a known entity) navigates to that entity.

- [ ] **Step 10: Commit**

```bash
git add src/lib/beat-sheet.ts src/lib/beat-sheet.test.ts src/components/beat-sheet-view.tsx src/components/entity-workspace.tsx
git commit -m "Add read-only Beat Sheet tab ordering plot entities via leads-into edges"
```

---

### Task 7: Right panel — stop stretching past its content

**Files:**
- Modify: `src/components/entity-workspace.tsx:299` (the `w-72` right panel div inside `EntityWorkspacePane`)

**Interfaces:** None — pure CSS class change, no new props or types.

- [ ] **Step 1: Add `self-start`**

Change (line 299, exact text depends on final line numbers after Tasks 4-6, search for this class string):

```tsx
      <div className="grid w-72 shrink-0 gap-4 overflow-y-auto border-l border-slate-800 bg-slate-900/40 p-4">
```

to:

```tsx
      <div className="grid w-72 shrink-0 self-start gap-4 overflow-y-auto border-l border-slate-800 bg-slate-900/40 p-4">
```

- [ ] **Step 2: Manual verification in the browser**

Open any entity in the fullscreen workspace. Confirm the right panel (Type/Tags/Color/Hex/sliders/Relationships) now sits at the top of the pane and does not stretch to fill the full viewport height when its content is shorter than the pane.

- [ ] **Step 3: Commit**

```bash
git add src/components/entity-workspace.tsx
git commit -m "Stop the entity workspace right panel from stretching past its content"
```

---

## Post-plan cleanup note

`StoryPropertyFields`'s right panel (`entity-workspace.tsx`, the `StoryWorkspacePane` function) uses the same `w-72 shrink-0 ...` container pattern as the entity right panel fixed in Task 7, but was not part of this plan's scope (the spec covers the entity right panel specifically, matching where the original overflow bug was found). If it shows the same full-height-stretch issue in practice, it's a one-line follow-up identical to Task 7's fix.
