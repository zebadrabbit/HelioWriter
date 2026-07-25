# Markdown Note Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the plain-textarea entity/story notes fields with a CodeMirror 6 live-preview markdown editor supporting `[[wiki-links]]` (autocomplete, click-to-navigate, backlinks), replacing the old substring-based mention auto-detection.

**Architecture:** Pure link-parsing/resolution/diff logic lives in `src/lib/wiki-links.ts` (shared by the server action and the client decoration code, unit tested). The CodeMirror live-preview extension (decorations + autocomplete + click handling) lives in `src/lib/markdown-live-preview.ts`. A thin `MarkdownNoteEditor` client component wraps CodeMirror and wires the extension into the existing entity/story forms, submitting through the same hidden-input-into-`<form action>` pattern those forms already use.

**Tech Stack:** Next.js 16 (webpack), React 19, Supabase, CodeMirror 6 (`@uiw/react-codemirror`, `@codemirror/lang-markdown`, `@codemirror/language`, `@codemirror/view`, `@codemirror/state`, `@codemirror/autocomplete`), vitest.

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-24-markdown-note-editor-design.md`.
- Notes-first scope only — no prose/manuscript editor, no dedicated full-screen editing view (stays in the existing modal/overlay dialogs).
- Notes stay plain markdown text in the DB — no JSON doc model, no new tables.
- **Deviation from spec, found during planning:** `entity_edges.source_id`/`target_id` both have foreign keys to `entities(id)` (see `supabase/migrations/0001_init.sql`), so a story's notes cannot have a persisted wiki-link edge (a story is not a row in `entities`). Story notes get the full editor (live preview, autocomplete, click-to-navigate to an entity) but **no** `syncWikiLinks`/edge persistence and **no** backlinks list — only entity notes get those. This is called out explicitly in Task 7.
- `"linked"` is the reserved `entity_edges.label` value used for wiki-link-sourced edges; it must never collide with user-typed relationship labels from the existing "Connect entities" form (that form is untouched by this plan).
- Every task that touches `.ts`/`.tsx` files ends with `npx tsc --noEmit` passing (run from `/home/winter/work/HelioWriter`) and `npm run test` showing no new failures (baseline: existing suite passes; there is no pre-existing failure to compare against in this repo, unlike the HelioVerse sibling package).
- Migrations are applied by hand per this project's convention (see `README.md`): `docker exec -i supabase-db psql -U postgres -d postgres < supabase/migrations/000X_file.sql`.

---

### Task 1: Story notes migration + install CodeMirror dependencies

**Files:**
- Create: `supabase/migrations/0003_story_notes.sql`
- Modify: `package.json` (via `npm install`, not by hand)

**Interfaces:**
- Produces: `stories.notes` column (`text not null default ''`) that Task 7 will read/write. `@uiw/react-codemirror`, `@codemirror/lang-markdown`, `@codemirror/language`, `@codemirror/view`, `@codemirror/state`, `@codemirror/autocomplete` importable from Task 4 onward.

- [ ] **Step 1: Write the migration**

Create `supabase/migrations/0003_story_notes.sql`:

```sql
-- Per-story markdown notes body (the story's own Obsidian-style note).
alter table public.stories
  add column if not exists notes text not null default '';
```

- [ ] **Step 2: Apply the migration**

Run: `docker exec -i supabase-db psql -U postgres -d postgres < supabase/migrations/0003_story_notes.sql`
Expected: `ALTER TABLE` printed, no errors.

- [ ] **Step 3: Install CodeMirror dependencies**

Run (from `/home/winter/work/HelioWriter`):
```bash
npm install @uiw/react-codemirror @codemirror/lang-markdown @codemirror/language @codemirror/view @codemirror/state @codemirror/autocomplete
```
Expected: `package.json`/`package-lock.json` updated, install succeeds with no peer-dependency errors.

- [ ] **Step 4: Commit**

```bash
git add supabase/migrations/0003_story_notes.sql package.json package-lock.json
git commit -m "Add stories.notes column and CodeMirror dependencies"
```

---

### Task 2: Pure wiki-link parsing/resolution/diff logic

**Files:**
- Create: `src/lib/wiki-links.ts`
- Test: `src/lib/wiki-links.test.ts`

**Interfaces:**
- Consumes: nothing (pure, no project imports).
- Produces (used by Task 3 and Task 4):
  - `export const WIKI_LINK_PATTERN: RegExp` — global regex matching closed `[[Label]]` references, capture group 1 = the label text.
  - `export type WikiLinkCandidate = { id: string; label: string }`
  - `export function parseWikiLinks(notes: string): string[]`
  - `export function resolveWikiLinkTargets(labels: string[], candidates: WikiLinkCandidate[], selfId?: string): string[]`
  - `export function diffWikiLinkEdges(currentTargetIds: string[], desiredTargetIds: string[]): { toDelete: string[]; toInsert: string[] }`

- [ ] **Step 1: Write the failing tests**

Create `src/lib/wiki-links.test.ts`:

```ts
import { describe, expect, it } from "vitest";

import { diffWikiLinkEdges, parseWikiLinks, resolveWikiLinkTargets } from "./wiki-links";

describe("parseWikiLinks", () => {
  it("extracts closed wiki-links only", () => {
    expect(parseWikiLinks("Meets [[Bernard Kessler]] near [[The Lattice]].")).toEqual([
      "Bernard Kessler",
      "The Lattice",
    ]);
  });

  it("ignores unclosed brackets", () => {
    expect(parseWikiLinks("An open [[reference with no close")).toEqual([]);
  });

  it("trims whitespace inside the brackets and drops empty ones", () => {
    expect(parseWikiLinks("[[  Dot Reyes  ]] and [[   ]]")).toEqual(["Dot Reyes"]);
  });

  it("returns an empty array for notes with no links", () => {
    expect(parseWikiLinks("Just plain prose.")).toEqual([]);
  });
});

describe("resolveWikiLinkTargets", () => {
  const candidates = [
    { id: "1", label: "Bernard Kessler" },
    { id: "2", label: "Dot Reyes" },
    { id: "3", label: "dot reyes" }, // duplicate label, different case
  ];

  it("resolves labels case-insensitively", () => {
    expect(resolveWikiLinkTargets(["bernard kessler"], candidates)).toEqual(["1"]);
  });

  it("skips unresolved labels silently", () => {
    expect(resolveWikiLinkTargets(["Nobody Here"], candidates)).toEqual([]);
  });

  it("resolves a duplicate label to the first matching candidate", () => {
    expect(resolveWikiLinkTargets(["Dot Reyes"], candidates)).toEqual(["2"]);
  });

  it("excludes the selfId even if it would otherwise match", () => {
    expect(resolveWikiLinkTargets(["Bernard Kessler"], candidates, "1")).toEqual([]);
  });

  it("de-duplicates repeated labels resolving to the same id", () => {
    expect(resolveWikiLinkTargets(["Bernard Kessler", "bernard kessler"], candidates)).toEqual(["1"]);
  });
});

describe("diffWikiLinkEdges", () => {
  it("finds targets to delete and targets to insert", () => {
    expect(diffWikiLinkEdges(["a", "b"], ["b", "c"])).toEqual({
      toDelete: ["a"],
      toInsert: ["c"],
    });
  });

  it("returns empty arrays when nothing changed", () => {
    expect(diffWikiLinkEdges(["a", "b"], ["b", "a"])).toEqual({
      toDelete: [],
      toInsert: [],
    });
  });

  it("handles an empty desired set (all current targets get deleted)", () => {
    expect(diffWikiLinkEdges(["a"], [])).toEqual({ toDelete: ["a"], toInsert: [] });
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/lib/wiki-links.test.ts`
Expected: FAIL — `Cannot find module './wiki-links'` (the module doesn't exist yet).

- [ ] **Step 3: Write the implementation**

Create `src/lib/wiki-links.ts`:

```ts
export const WIKI_LINK_PATTERN = /\[\[([^\]]+)\]\]/g;

export function parseWikiLinks(notes: string): string[] {
  return [...notes.matchAll(WIKI_LINK_PATTERN)]
    .map((match) => match[1].trim())
    .filter((label) => label.length > 0);
}

export type WikiLinkCandidate = { id: string; label: string };

export function resolveWikiLinkTargets(
  labels: string[],
  candidates: WikiLinkCandidate[],
  selfId?: string,
): string[] {
  const idByLabel = new Map<string, string>();
  for (const candidate of candidates) {
    if (candidate.id === selfId) {
      continue;
    }
    const key = candidate.label.trim().toLowerCase();
    if (!idByLabel.has(key)) {
      idByLabel.set(key, candidate.id);
    }
  }

  const resolved = new Set<string>();
  for (const label of labels) {
    const id = idByLabel.get(label.trim().toLowerCase());
    if (id) {
      resolved.add(id);
    }
  }
  return [...resolved];
}

export function diffWikiLinkEdges(
  currentTargetIds: string[],
  desiredTargetIds: string[],
): { toDelete: string[]; toInsert: string[] } {
  const current = new Set(currentTargetIds);
  const desired = new Set(desiredTargetIds);
  return {
    toDelete: currentTargetIds.filter((id) => !desired.has(id)),
    toInsert: desiredTargetIds.filter((id) => !current.has(id)),
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/lib/wiki-links.test.ts`
Expected: PASS, all 11 tests green.

- [ ] **Step 5: Commit**

```bash
git add src/lib/wiki-links.ts src/lib/wiki-links.test.ts
git commit -m "Add pure wiki-link parse/resolve/diff logic"
```

---

### Task 3: Wire wiki-link syncing into entity/story server actions

**Files:**
- Modify: `src/app/app/actions.ts:30-58` (remove `inferMentionedIds`/`linkMentions`, add `syncWikiLinks`), `:83-108` (`updateStory`), `:127-171` (`createEntity`), `:173-206` (`updateEntity`)

**Interfaces:**
- Consumes: `parseWikiLinks`, `resolveWikiLinkTargets`, `diffWikiLinkEdges`, `type WikiLinkCandidate` from `@/lib/wiki-links` (Task 2).
- Produces: `syncWikiLinks(supabase, entityId, storyId, notes)` — called from `createEntity`/`updateEntity`. No new exports needed by later tasks (UI tasks only need the DB columns this affects, not this function directly).

- [ ] **Step 1: Remove the old substring-mention code and add `syncWikiLinks`**

In `src/app/app/actions.ts`, replace lines 5 and 30-58 (the import line, `inferMentionedIds`, and `linkMentions`):

Old (line 5):
```ts
import { asString, coerceType, coerceUnitInterval } from "@/lib/form";
```

New:
```ts
import { asString, coerceType, coerceUnitInterval } from "@/lib/form";
import { diffWikiLinkEdges, parseWikiLinks, resolveWikiLinkTargets } from "@/lib/wiki-links";
```

Old (lines 30-58):
```ts
// ponytail: substring match on existing labels, not real NLP -- short/common
// names will false-positive occasionally.
function inferMentionedIds(notes: string, candidates: Array<{ id: string; label: string }>) {
  const haystack = notes.toLowerCase();
  return candidates.filter((candidate) => candidate.label.trim().length > 2 && haystack.includes(candidate.label.toLowerCase())).map((candidate) => candidate.id);
}

async function linkMentions(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  entityId: string,
  storyId: string,
  notes: string,
) {
  if (!notes) {
    return;
  }
  const { data: siblings } = await supabase.from("entities").select("id, label").eq("story_id", storyId).neq("id", entityId);

  const mentionedIds = inferMentionedIds(notes, siblings ?? []);
  if (mentionedIds.length === 0) {
    return;
  }
  await supabase
    .from("entity_edges")
    .upsert(
      mentionedIds.map((targetId) => ({ source_id: entityId, target_id: targetId, label: "mentioned" })),
      { onConflict: "source_id,target_id,label", ignoreDuplicates: true },
    );
}
```

New:
```ts
// Reserved entity_edges.label for wiki-link-sourced edges -- kept distinct
// from user-typed relationship labels (the "Connect entities" form) so
// syncing never touches an edge it didn't create itself.
const WIKI_LINK_LABEL = "linked";

async function syncWikiLinks(
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  entityId: string,
  storyId: string,
  notes: string,
) {
  const { data: siblings } = await supabase.from("entities").select("id, label").eq("story_id", storyId).neq("id", entityId);
  const desiredTargetIds = resolveWikiLinkTargets(parseWikiLinks(notes), siblings ?? [], entityId);

  const { data: existingEdges } = await supabase
    .from("entity_edges")
    .select("target_id")
    .eq("source_id", entityId)
    .eq("label", WIKI_LINK_LABEL);
  const currentTargetIds = (existingEdges ?? []).map((edge) => edge.target_id as string);

  const { toDelete, toInsert } = diffWikiLinkEdges(currentTargetIds, desiredTargetIds);

  if (toDelete.length > 0) {
    await supabase
      .from("entity_edges")
      .delete()
      .eq("source_id", entityId)
      .eq("label", WIKI_LINK_LABEL)
      .in("target_id", toDelete);
  }

  if (toInsert.length > 0) {
    await supabase
      .from("entity_edges")
      .upsert(
        toInsert.map((targetId) => ({ source_id: entityId, target_id: targetId, label: WIKI_LINK_LABEL })),
        { onConflict: "source_id,target_id,label", ignoreDuplicates: true },
      );
  }
}
```

Note this drops the old `if (!notes) return;` early exit on purpose: empty notes should also clear out any stale `"linked"` edges from a previous save, not leave them dangling forever (the old `linkMentions` never did this).

- [ ] **Step 2: Update the two call sites in `createEntity`/`updateEntity`**

In `createEntity` (currently line 168):
```ts
await linkMentions(supabase, created.id, storyId, notes);
```
becomes:
```ts
await syncWikiLinks(supabase, created.id, storyId, notes);
```

In `updateEntity` (currently line 203):
```ts
await linkMentions(supabase, entityId, storyId, notes);
```
becomes:
```ts
await syncWikiLinks(supabase, entityId, storyId, notes);
```

- [ ] **Step 3: Add `notes` to `updateStory`**

In `updateStory` (currently lines 83-108), add a `notes` read right after `theme`:

```ts
export async function updateStory(formData: FormData) {
  const { supabase } = await requireUser();

  const storyId = asString(formData.get("story_id"));
  const name = asString(formData.get("name"));
  const theme = asString(formData.get("theme"));
  const notes = asString(formData.get("notes"));
  const color = asString(formData.get("color")) || "#6aa3ff";
  const status = asString(formData.get("status")) || "active";
  const bloomIntensityRaw = Number(formData.get("bloom_intensity"));
  const bloomIntensity = Number.isFinite(bloomIntensityRaw) ? Math.min(3, Math.max(0.2, bloomIntensityRaw)) : 1;

  if (!storyId || !name || !theme) {
    fail("Missing story id, name, or theme.");
  }

  const { error } = await supabase
    .from("stories")
    .update({ name, theme, notes, color, status, bloom_intensity: bloomIntensity })
    .eq("id", storyId);

  if (error) {
    fail(`Could not update story: ${error.message}`);
  }

  redirect("/app?message=Story%20updated.");
}
```

(`createStory` is untouched — new stories start with the column's `''` default, edited later through `updateStory`, same pattern already used for `bloom_intensity`.)

- [ ] **Step 4: Typecheck and run the existing test suite**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run`
Expected: all existing tests still pass (this task doesn't change `src/lib/form.ts` or `src/lib/export-story.ts`).

- [ ] **Step 5: Commit**

```bash
git add src/app/app/actions.ts
git commit -m "Replace substring mention-detection with wiki-link syncing"
```

---

### Task 4: CodeMirror live-preview extension

**Files:**
- Create: `src/lib/markdown-live-preview.ts`

**Interfaces:**
- Consumes: `WIKI_LINK_PATTERN` from `@/lib/wiki-links` (Task 2).
- Produces (used by Task 5):
  - `export type WikiLinkTarget = { id: string; label: string }`
  - `export function createLivePreviewExtension(entityOptions: WikiLinkTarget[], onNavigate: (entityId: string) => void): Extension[]`
  - `export function wikiLinkCompletionSource(entityOptions: WikiLinkTarget[]): (context: CompletionContext) => CompletionResult | null`

- [ ] **Step 1: Write the extension module**

Create `src/lib/markdown-live-preview.ts`:

```ts
import type { CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

import { WIKI_LINK_PATTERN } from "./wiki-links";

export type WikiLinkTarget = { id: string; label: string };

const hiddenMark = Decoration.mark({ class: "cm-wiki-hidden" });
const headingMark = Decoration.mark({ class: "cm-wiki-heading" });
const boldMark = Decoration.mark({ class: "cm-wiki-bold" });
const italicMark = Decoration.mark({ class: "cm-wiki-italic" });
const linkMark = Decoration.mark({ class: "cm-wiki-link" });
const brokenLinkMark = Decoration.mark({ class: "cm-wiki-link-broken" });

const wikiLinkTheme = EditorView.baseTheme({
  ".cm-wiki-hidden": { display: "none" },
  ".cm-wiki-heading": { fontWeight: "700", fontSize: "1.15em" },
  ".cm-wiki-bold": { fontWeight: "700" },
  ".cm-wiki-italic": { fontStyle: "italic" },
  ".cm-wiki-link": {
    backgroundColor: "rgba(34, 211, 238, 0.15)",
    borderRadius: "4px",
    padding: "0 4px",
    color: "#67e8f9",
    cursor: "pointer",
  },
  ".cm-wiki-link-broken": {
    backgroundColor: "rgba(248, 113, 113, 0.12)",
    borderRadius: "4px",
    padding: "0 4px",
    color: "#fca5a5",
    borderBottom: "1px dashed #f87171",
    cursor: "pointer",
  },
});

type DecoSpec = { from: number; to: number; deco: Decoration };

const HEADING_NODE_NAMES = new Set([
  "ATXHeading1",
  "ATXHeading2",
  "ATXHeading3",
  "ATXHeading4",
  "ATXHeading5",
  "ATXHeading6",
]);

function buildDecorations(view: EditorView, labelSet: Set<string>): DecorationSet {
  const specs: DecoSpec[] = [];
  const cursorLine = view.state.doc.lineAt(view.state.selection.main.head).number;
  const tree = syntaxTree(view.state);

  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: (node) => {
        const isHeading = HEADING_NODE_NAMES.has(node.name);
        const isEmphasis = node.name === "StrongEmphasis" || node.name === "Emphasis";
        if (!isHeading && !isEmphasis) {
          return;
        }
        if (view.state.doc.lineAt(node.from).number === cursorLine) {
          return; // active line shows raw markdown
        }
        if (isHeading) {
          const markChild = node.node.getChild("HeaderMark");
          if (markChild) {
            specs.push({ from: markChild.from, to: Math.min(markChild.to + 1, node.to), deco: hiddenMark });
          }
          specs.push({ from: node.from, to: node.to, deco: headingMark });
        } else {
          for (const mark of node.node.getChildren("EmphasisMark")) {
            specs.push({ from: mark.from, to: mark.to, deco: hiddenMark });
          }
          specs.push({ from: node.from, to: node.to, deco: node.name === "StrongEmphasis" ? boldMark : italicMark });
        }
      },
    });

    const text = view.state.doc.sliceString(from, to);
    for (const match of text.matchAll(WIKI_LINK_PATTERN)) {
      const start = from + (match.index ?? 0);
      const end = start + match[0].length;
      if (view.state.doc.lineAt(start).number === cursorLine) {
        continue;
      }
      const resolved = labelSet.has(match[1].trim().toLowerCase());
      specs.push({ from: start, to: start + 2, deco: hiddenMark });
      specs.push({ from: start + 2, to: end - 2, deco: resolved ? linkMark : brokenLinkMark });
      specs.push({ from: end - 2, to: end, deco: hiddenMark });
    }
  }

  specs.sort((a, b) => a.from - b.from || a.to - b.to);
  const builder = new RangeSetBuilder<Decoration>();
  for (const spec of specs) {
    if (spec.from < spec.to) {
      builder.add(spec.from, spec.to, spec.deco);
    }
  }
  return builder.finish();
}

function livePreviewPlugin(entityOptions: WikiLinkTarget[]) {
  const labelSet = new Set(entityOptions.map((entity) => entity.label.trim().toLowerCase()));
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = buildDecorations(view, labelSet);
      }
      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged || update.selectionSet) {
          this.decorations = buildDecorations(update.view, labelSet);
        }
      }
    },
    { decorations: (instance) => instance.decorations },
  );
}

function wikiLinkClickHandler(entityOptions: WikiLinkTarget[], onNavigate: (entityId: string) => void) {
  return EditorView.domEventHandlers({
    click(event, view) {
      const target = event.target as HTMLElement;
      if (!target.classList.contains("cm-wiki-link")) {
        return false;
      }
      const pos = view.posAtDOM(target);
      const line = view.state.doc.lineAt(pos);
      const lineText = view.state.doc.sliceString(line.from, line.to);
      for (const match of lineText.matchAll(WIKI_LINK_PATTERN)) {
        const start = line.from + (match.index ?? 0);
        const end = start + match[0].length;
        if (pos < start || pos > end) {
          continue;
        }
        const label = match[1].trim().toLowerCase();
        const found = entityOptions.find((entity) => entity.label.trim().toLowerCase() === label);
        if (found) {
          onNavigate(found.id);
        }
        return true;
      }
      return false;
    },
  });
}

export function createLivePreviewExtension(entityOptions: WikiLinkTarget[], onNavigate: (entityId: string) => void) {
  return [wikiLinkTheme, livePreviewPlugin(entityOptions), wikiLinkClickHandler(entityOptions, onNavigate)];
}

export function wikiLinkCompletionSource(entityOptions: WikiLinkTarget[]) {
  return (context: CompletionContext): CompletionResult | null => {
    const match = context.matchBefore(/\[\[([^\]]*)$/);
    if (!match) {
      return null;
    }
    const query = match.text.slice(2).toLowerCase();
    const options = entityOptions
      .filter((entity) => entity.label.toLowerCase().includes(query))
      .slice(0, 20)
      .map((entity) => ({ label: entity.label, apply: `${entity.label}]]` }));
    return { from: match.from + 2, options, validFor: /^[^\]]*$/ };
  };
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors. (This file has no automated test — the spec documents why: CM6 decoration/interaction behavior isn't realistically unit-testable. It gets verified by hand in the browser in Task 6/7.)

- [ ] **Step 3: Commit**

```bash
git add src/lib/markdown-live-preview.ts
git commit -m "Add CodeMirror live-preview extension for markdown notes"
```

---

### Task 5: `MarkdownNoteEditor` component

**Files:**
- Create: `src/components/markdown-note-editor.tsx`

**Interfaces:**
- Consumes: `createLivePreviewExtension`, `wikiLinkCompletionSource`, `type WikiLinkTarget` from `@/lib/markdown-live-preview` (Task 4); `EDIT_ENTITY_EVENT` from `@/components/create-entity-overlay` (existing).
- Produces (used by Task 6 and Task 7): default export `MarkdownNoteEditor` component with props `{ name: string; defaultValue: string; entityOptions: WikiLinkTarget[] }`. Re-exports `type WikiLinkTarget`.

- [ ] **Step 1: Write the component**

Create `src/components/markdown-note-editor.tsx`:

```tsx
"use client";

import CodeMirror from "@uiw/react-codemirror";
import { autocompletion } from "@codemirror/autocomplete";
import { markdown } from "@codemirror/lang-markdown";
import { useMemo, useState } from "react";

import { EDIT_ENTITY_EVENT } from "@/components/create-entity-overlay";
import { createLivePreviewExtension, wikiLinkCompletionSource, type WikiLinkTarget } from "@/lib/markdown-live-preview";

export type { WikiLinkTarget };

type MarkdownNoteEditorProps = {
  name: string;
  defaultValue: string;
  entityOptions: WikiLinkTarget[];
};

export default function MarkdownNoteEditor({ name, defaultValue, entityOptions }: MarkdownNoteEditorProps) {
  const [value, setValue] = useState(defaultValue);

  const extensions = useMemo(
    () => [
      markdown(),
      autocompletion({ override: [wikiLinkCompletionSource(entityOptions)] }),
      ...createLivePreviewExtension(entityOptions, (entityId) => {
        window.dispatchEvent(new CustomEvent(EDIT_ENTITY_EVENT, { detail: { entityId } }));
      }),
    ],
    // entityOptions is derived fresh from server data each render; re-creating
    // extensions when its identity changes is correct, not wasteful -- CM6
    // extensions are cheap to rebuild and this only happens on real data changes.
    [entityOptions],
  );

  return (
    <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
      Notes
      <div className="overflow-hidden rounded-lg border border-slate-700 bg-slate-950/60 normal-case text-slate-100">
        <CodeMirror
          value={value}
          height="200px"
          theme="dark"
          basicSetup={{ lineNumbers: false, foldGutter: false }}
          extensions={extensions}
          onChange={(nextValue) => setValue(nextValue)}
        />
      </div>
      <input type="hidden" name={name} value={value} />
    </label>
  );
}
```

- [ ] **Step 2: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 3: Commit**

```bash
git add src/components/markdown-note-editor.tsx
git commit -m "Add MarkdownNoteEditor component"
```

---

### Task 6: Wire the editor + backlinks into entity create/edit

**Files:**
- Modify: `src/components/create-entity-form.tsx` (replace notes `<textarea>`, add `edges` prop + backlinks list)
- Modify: `src/components/create-entity-overlay.tsx` (thread `edges` prop through)
- Modify: `src/app/app/page.tsx:166-171` (pass `edges` into `CreateEntityOverlay`)

**Interfaces:**
- Consumes: `MarkdownNoteEditor`, `type WikiLinkTarget` from `@/components/markdown-note-editor` (Task 5).
- Produces: nothing further downstream (UI leaf).

- [ ] **Step 1: Replace the notes textarea and add backlinks in `create-entity-form.tsx`**

In `src/components/create-entity-form.tsx`, add an import and an `EdgeOption` type near the top (after the existing `EntityOption`/`EntityInitialValues` types):

```ts
import MarkdownNoteEditor from "@/components/markdown-note-editor";

type EdgeOption = { source_id: string; target_id: string; label: string | null };
```

Add `edges` to `CreateEntityFormProps` (default to an empty array so the left-panel plain create form, which has no existing entity to backlink to, doesn't need updating):

```ts
type CreateEntityFormProps = {
  stories: StoryOption[];
  entities: EntityOption[];
  edges?: EdgeOption[];
  formAction: (formData: FormData) => void | Promise<void>;
  defaultStoryId?: string;
  initialValues?: EntityInitialValues;
};
```

Update the component signature to destructure `edges = []`:

```tsx
export default function CreateEntityForm({ stories, entities, edges = [], formAction, defaultStoryId, initialValues }: CreateEntityFormProps) {
```

Replace the notes `<label>`/`<textarea>` block:

```tsx
      <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
        Notes
        <textarea
          name="notes"
          placeholder="Notes / description"
          rows={3}
          defaultValue={initialValues?.notes}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm normal-case text-slate-100 outline-none focus:border-slate-500"
        />
      </label>
```

with:

```tsx
      <MarkdownNoteEditor
        name="notes"
        defaultValue={initialValues?.notes ?? ""}
        entityOptions={entities
          .filter((entity) => entity.story_id === storyId && entity.id !== initialValues?.id)
          .map((entity) => ({ id: entity.id, label: entity.label }))}
      />

      {initialValues && (() => {
        const backlinks = edges
          .filter((edge) => edge.target_id === initialValues.id && edge.label === "linked")
          .map((edge) => entities.find((entity) => entity.id === edge.source_id))
          .filter((entity): entity is EntityOption => Boolean(entity));
        if (backlinks.length === 0) {
          return null;
        }
        return (
          <div className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
            <span>Linked from</span>
            <ul className="grid gap-0.5 normal-case text-slate-300">
              {backlinks.map((entity) => (
                <li key={entity.id}>{entity.label}</li>
              ))}
            </ul>
          </div>
        );
      })()}
```

- [ ] **Step 2: Thread `edges` through `create-entity-overlay.tsx`**

In `src/components/create-entity-overlay.tsx`, add `edges` to the props type:

```ts
type EdgeOption = { source_id: string; target_id: string; label: string | null };

type CreateEntityOverlayProps = {
  stories: StoryOption[];
  entities: EntityInitialValues[];
  edges: EdgeOption[];
  createEntityAction: (formData: FormData) => void | Promise<void>;
  updateEntityAction: (formData: FormData) => void | Promise<void>;
};
```

Update the component signature:

```tsx
export default function CreateEntityOverlay({ stories, entities, edges, createEntityAction, updateEntityAction }: CreateEntityOverlayProps) {
```

Pass `edges` through to `CreateEntityForm`:

```tsx
        <CreateEntityForm
          formAction={editingEntity ? updateEntityAction : createEntityAction}
          stories={stories}
          entities={entities}
          edges={edges}
          defaultStoryId={stories.length === 1 ? stories[0].id : undefined}
          initialValues={editingEntity}
        />
```

- [ ] **Step 3: Pass `edges` from `page.tsx`**

In `src/app/app/page.tsx`, update the `CreateEntityOverlay` call (currently lines 166-171):

```tsx
      <CreateEntityOverlay
        createEntityAction={createEntity}
        updateEntityAction={updateEntity}
        stories={stories.map((story) => ({ id: story.id, name: story.name }))}
        entities={entities}
        edges={edges}
      />
```

- [ ] **Step 4: Typecheck and run tests**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run`
Expected: all tests pass.

- [ ] **Step 5: Rebuild HelioVerse and restart the dev server, then verify by hand**

This step doesn't touch HelioVerse, but restart the app dev server to pick up the new code:

Run: `./manage.sh restart`

In the browser:
1. Open an existing entity's edit dialog. Confirm the notes field is now the CodeMirror editor, not a plain textarea.
2. Type `# Heading` on one line, then click to a different line — confirm the `#` hides and the text renders larger/bold; click back onto that line — confirm the raw `# Heading` reappears.
3. Do the same check for `**bold**` and `*italic*`.
4. Type `[[` — confirm an autocomplete dropdown of other entities in the same story appears; select one — confirm it inserts `[[Label]]` and the brackets hide once the cursor leaves that line, rendering as a cyan pill.
5. Type `[[Nonexistent Entity]]` — confirm it renders as a broken-style (dashed/reddish) pill.
6. Save the entity. Re-open it — confirm the `[[Label]]` you added is still there and, in a *different* entity that the note links to, a "Linked from" section now lists this entity.
7. Click the cyan pill for a resolved link — confirm it opens that entity's own edit dialog.
8. Remove the `[[Label]]` reference from the notes text and save again — confirm the "Linked from" backlink disappears from the other entity when you reopen it.

- [ ] **Step 6: Commit**

```bash
git add src/components/create-entity-form.tsx src/components/create-entity-overlay.tsx src/app/app/page.tsx
git commit -m "Wire markdown note editor and backlinks into entity edit dialog"
```

---

### Task 7: Wire the editor into story edit (no edge persistence)

**Files:**
- Modify: `src/components/edit-story-overlay.tsx` (add `notes` to `StoryInitialValues`, add the editor to `StoryForm`)
- Modify: `src/app/app/page.tsx` (select `notes` from stories, add to `StoryRecord`)

**Interfaces:**
- Consumes: `MarkdownNoteEditor`, `type WikiLinkTarget` from `@/components/markdown-note-editor` (Task 5).
- Produces: nothing further downstream (UI leaf).

- [ ] **Step 1: Add `notes` to the stories query and type in `page.tsx`**

In `src/app/app/page.tsx`, update the `StoryRecord` type (currently lines 21-29):

```ts
type StoryRecord = {
  id: string;
  name: string;
  theme: string;
  status: string;
  color: string;
  bloom_intensity: number;
  notes: string;
  updated_at: string;
};
```

Update the stories select (currently line 74):

```ts
  const { data: storiesRaw } = await supabase
    .from("stories")
    .select("id, name, theme, status, color, bloom_intensity, notes, updated_at")
    .order("updated_at", { ascending: false });
```

- [ ] **Step 2: Add `notes` to `StoryInitialValues` and the form in `edit-story-overlay.tsx`**

In `src/components/edit-story-overlay.tsx`, add an import for the editor and update the type (currently lines 1-16):

```tsx
"use client";

import { Download, Maximize2 } from "lucide-react";
import { useEffect, useState } from "react";
import { OPEN_EVENT } from "helioverse";

import MarkdownNoteEditor from "@/components/markdown-note-editor";
import { buildStoryMarkdown, type ExportEdge, type ExportEntity } from "@/lib/export-story";

export type StoryInitialValues = {
  id: string;
  name: string;
  theme: string;
  status: string;
  color: string;
  bloom_intensity: number;
  notes: string;
};
```

Pass `storyEntities` into `StoryForm` (currently line 119):

```tsx
        <StoryForm key={story.id} story={story} entities={storyEntities} updateStoryAction={updateStoryAction} />
```

Update `StoryForm`'s signature and add the editor field (currently lines 125-127):

```tsx
function StoryForm({
  story,
  entities,
  updateStoryAction,
}: {
  story: StoryInitialValues;
  entities: Array<{ id: string; label: string }>;
  updateStoryAction: EditStoryOverlayProps["updateStoryAction"];
}) {
  const [color, setColor] = useState(story.color);
  const [bloomIntensity, setBloomIntensity] = useState(story.bloom_intensity);
```

Add the editor right after the "Central theme" `<label>` block (currently ending at line 152, before the color grid):

```tsx
      <MarkdownNoteEditor name="notes" defaultValue={story.notes} entityOptions={entities} />
```

Note: `storyEntities` in the outer component is already typed `(ExportEntity & { story_id: string })[]`, which has an `id`/`label` — this satisfies `Array<{ id: string; label: string }>` structurally, no mapping needed.

Also note: per the Global Constraints deviation, this editor has no "Linked from" backlinks section and clicking a `[[link]]` here navigates to that entity's edit dialog (via the same `EDIT_ENTITY_EVENT` wired inside `MarkdownNoteEditor`) but does **not** create or remove any `entity_edges` row — `updateStory` (Task 3) only ever writes the raw `notes` text.

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Verify by hand**

Run: `./manage.sh restart`, then in the browser:
1. Open a story's edit overlay (click its star). Confirm a "Notes" markdown editor now appears below "Central theme".
2. Type `[[SomeEntityLabel]]` where that entity exists in this story — confirm it renders as a resolved (cyan) pill once the cursor moves off that line.
3. Click the pill — confirm it opens that entity's edit dialog.
4. Save the story, reopen it — confirm the notes text persisted.
5. Confirm no "Linked from" section appears anywhere for this story (expected — stories don't get backlinks per the deviation above), and confirm the linked entity's own edit dialog does *not* list this story as a backlink either.

- [ ] **Step 5: Commit**

```bash
git add src/components/edit-story-overlay.tsx src/app/app/page.tsx
git commit -m "Add markdown notes editor to story edit overlay"
```

---

### Task 8: Final sweep

**Files:** none new — this is a verification-only task.

- [ ] **Step 1: Full project typecheck and test run**

Run: `npx tsc --noEmit`
Expected: no errors.

Run: `npx vitest run`
Expected: all tests pass, including the new `src/lib/wiki-links.test.ts`.

- [ ] **Step 2: Confirm the old mention mechanism is fully gone**

Run: `grep -rn "inferMentionedIds\|linkMentions\|\"mentioned\"" src/`
Expected: no matches (both were fully replaced in Task 3; any leftover reference is a bug to fix before continuing).

- [ ] **Step 3: End-to-end manual QA pass in the browser**

Run: `./manage.sh restart`. Walk through, in one sitting:
1. Create a brand-new entity with notes containing a `[[wiki-link]]` to an existing entity in the same story — confirm the edge appears (check the other entity's "Linked from" list).
2. Edit that note to remove the link and save — confirm the backlink disappears.
3. Confirm a manually-created relationship (via the existing "Connect entities" form, a custom label) still shows up in the 3D context panel's "Relationships" list and was *not* affected by any of the above.
4. Confirm story notes still edit/save/click-navigate correctly (re-check Task 7's steps once more now that entity-side changes are also in place).

- [ ] **Step 4: Commit if anything was fixed during this sweep**

If Steps 1-3 required any fixes, commit them with a message describing what was fixed. If nothing needed fixing, no commit is needed for this task.
