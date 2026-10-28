"use client";

import { useMemo, useRef, useState } from "react";

import type { EditorView } from "@codemirror/view";

import BeatSheetView from "@/components/beat-sheet-view";
import EntityPropertyFields from "@/components/entity-property-fields";
import MarkdownNoteEditor from "@/components/markdown-note-editor";
import MarkdownToolbar from "@/components/markdown-toolbar";
import StoryPropertyFields from "@/components/story-property-fields";
import { getBacklinks, getManualRelationships, type RelationshipEdge } from "@/lib/entity-relationships";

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

  const requestCollapse = () => {
    if (notesDirty && !window.confirm("Discard unsaved changes to this note?")) {
      return;
    }
    onCollapse();
  };

  const entityOptions = useMemo(() => entities.map((entity) => ({ id: entity.id, label: entity.label })), [entities]);

  const parentCandidates = useMemo(
    () => entities.filter((entity) => entity.id !== selectedEntity?.id),
    [entities, selectedEntity?.id],
  );

  const entityPaneOptions = useMemo(
    () => entityOptions.filter((option) => option.id !== selectedEntity?.id),
    [entityOptions, selectedEntity?.id],
  );

  return (
    <div
      className="fixed inset-0 z-50 flex bg-slate-950"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          requestCollapse();
        }
      }}
    >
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
            onSave={() => setNotesDirty(false)}
            onCollapse={requestCollapse}
            onNavigateEntity={(entityId) => requestSelect({ kind: "entity", id: entityId })}
          />
        ) : selectedEntity ? (
          <EntityWorkspacePane
            entity={selectedEntity}
            entities={entities}
            entityOptions={entityPaneOptions}
            allEntityOptions={entityOptions}
            parentCandidates={parentCandidates}
            edges={edges}
            updateEntityAction={updateEntityAction}
            onNotesChange={() => setNotesDirty(true)}
            onSave={() => setNotesDirty(false)}
            onCollapse={requestCollapse}
            onNavigateEntity={(entityId) => requestSelect({ kind: "entity", id: entityId })}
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
  onSave,
  onCollapse,
  onNavigateEntity,
}: {
  story: WorkspaceStory;
  entityOptions: Array<{ id: string; label: string }>;
  updateStoryAction: (formData: FormData) => void | Promise<void>;
  onNotesChange: () => void;
  onSave: () => void;
  onCollapse: () => void;
  onNavigateEntity: (entityId: string) => void;
}) {
  return (
    <form action={updateStoryAction} onSubmit={onSave} className="flex flex-1 overflow-hidden">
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
          <MarkdownNoteEditor
            name="notes"
            defaultValue={story.notes}
            entityOptions={entityOptions}
            height="100%"
            onChange={onNotesChange}
            onNavigateEntity={onNavigateEntity}
          />
        </div>
      </div>
      <div className="grid w-72 shrink-0 self-start max-h-full gap-4 overflow-y-auto border-l border-slate-800 bg-slate-900/40 p-4">
        <StoryPropertyFields color={story.color} bloomIntensity={story.bloom_intensity} status={story.status} />
      </div>
    </form>
  );
}

function EntityWorkspacePane({
  entity,
  entities,
  entityOptions,
  allEntityOptions,
  parentCandidates,
  edges,
  updateEntityAction,
  onNotesChange,
  onSave,
  onCollapse,
  onNavigateEntity,
}: {
  entity: WorkspaceEntity;
  entities: WorkspaceEntity[];
  entityOptions: Array<{ id: string; label: string }>;
  allEntityOptions: Array<{ id: string; label: string }>;
  parentCandidates: WorkspaceEntity[];
  edges: RelationshipEdge[];
  updateEntityAction: (formData: FormData) => void | Promise<void>;
  onNotesChange: () => void;
  onSave: () => void;
  onCollapse: () => void;
  onNavigateEntity: (entityId: string) => void;
}) {
  const backlinks = getBacklinks(entity.id, edges, entities);
  const manualRelationships = getManualRelationships(entity.id, edges, entities);
  const notesViewRef = useRef<EditorView | null>(null);
  const characterSheetViewRef = useRef<EditorView | null>(null);
  const [activeTab, setActiveTab] = useState<"notes" | "beats" | "character">("notes");
  const isCharacter = entity.type === "character";

  return (
    <form action={updateEntityAction} onSubmit={onSave} className="flex flex-1 overflow-hidden">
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
            <BeatSheetView
              storyId={entity.story_id}
              entities={entities}
              edges={edges}
              entityOptions={allEntityOptions}
              onNavigateEntity={onNavigateEntity}
            />
          </div>
        )}
      </div>
      <div className="grid w-72 shrink-0 self-start max-h-full gap-4 overflow-y-auto border-l border-slate-800 bg-slate-900/40 p-4">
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
          <div className="grid min-w-0 gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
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
