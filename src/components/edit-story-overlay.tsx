"use client";

import { Download, Maximize2 } from "lucide-react";
import { useEffect, useState } from "react";
import { OPEN_EVENT } from "helioverse";

import EntityWorkspace from "@/components/entity-workspace";
import MarkdownNoteEditor from "@/components/markdown-note-editor";
import StoryPropertyFields from "@/components/story-property-fields";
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

type EditStoryOverlayProps = {
  stories: StoryInitialValues[];
  entities: (ExportEntity & { story_id: string; color: string; scale: number; character_sheet: string; created_at: string })[];
  edges: ExportEdge[];
  updateStoryAction: (formData: FormData) => void | Promise<void>;
  updateEntityAction: (formData: FormData) => void | Promise<void>;
};

function downloadMarkdown(story: StoryInitialValues, entities: ExportEntity[], edges: ExportEdge[]) {
  const markdown = buildStoryMarkdown(story, entities, edges);
  const blob = new Blob([markdown], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${story.name.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-beat-sheet.md`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export default function EditStoryOverlay({ stories, entities, edges, updateStoryAction, updateEntityAction }: EditStoryOverlayProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const onOpenTarget = (event: Event) => {
      const detail = (event as CustomEvent<{ bodyId?: string; tier?: string }>).detail;
      if (!detail?.bodyId || detail.tier !== "root") {
        return;
      }
      const storyId = detail.bodyId.startsWith("story:") ? detail.bodyId.slice("story:".length) : detail.bodyId;
      setEditingId(storyId);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (event.defaultPrevented) {
          return;
        }
        setEditingId(null);
        setExpanded(false);
      }
    };

    window.addEventListener(OPEN_EVENT, onOpenTarget);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(OPEN_EVENT, onOpenTarget);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  const story = editingId ? stories.find((entry) => entry.id === editingId) : undefined;

  if (!story) {
    return null;
  }

  const storyEntities = entities.filter((entity) => entity.story_id === story.id);
  const storyEntityIds = new Set(storyEntities.map((entity) => entity.id));
  const storyEdges = edges.filter((edge) => storyEntityIds.has(edge.source_id) && storyEntityIds.has(edge.target_id));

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

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
      <div className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900/90 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs tracking-[0.24em] text-slate-400">CENTRAL THEME</p>
            <h2 className="mt-2 text-lg font-medium text-slate-100">{story.name}</h2>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => downloadMarkdown(story, storyEntities, storyEdges)}
              className="rounded-full p-1.5 text-slate-400 transition hover:text-slate-100"
              aria-label="Export beat sheet as Markdown"
              title="Export beat sheet as Markdown"
            >
              <Download className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="rounded-full p-1.5 text-slate-400 transition hover:text-slate-100"
              aria-label="Open full editor"
              title="Open full editor"
            >
              <Maximize2 className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setExpanded(false);
              }}
              className="rounded-full px-2 py-1 text-slate-400 transition hover:text-slate-100"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
        </div>

        <StoryForm key={story.id} story={story} entities={storyEntities} updateStoryAction={updateStoryAction} />
      </div>
    </div>
  );
}

function StoryForm({
  story,
  entities,
  updateStoryAction,
}: {
  story: StoryInitialValues;
  entities: Array<{ id: string; label: string }>;
  updateStoryAction: EditStoryOverlayProps["updateStoryAction"];
}) {
  return (
    <form action={updateStoryAction} className="mt-4 grid gap-3">
      <input type="hidden" name="story_id" value={story.id} />

      <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
        Name
        <input
          required
          name="name"
          defaultValue={story.name}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm normal-case text-slate-100 outline-none focus:border-slate-500"
        />
      </label>

      <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
        Central theme
        <textarea
          required
          name="theme"
          rows={4}
          defaultValue={story.theme}
          className="rounded-lg border border-slate-700 bg-slate-950/60 px-4 py-3 text-sm normal-case text-slate-100 outline-none focus:border-cyan-300/60"
        />
      </label>

      <MarkdownNoteEditor name="notes" defaultValue={story.notes} entityOptions={entities} />

      <StoryPropertyFields color={story.color} bloomIntensity={story.bloom_intensity} status={story.status} />

      <button
        type="submit"
        className="rounded-full border border-slate-600 px-4 py-2 text-sm text-slate-100 transition hover:border-slate-300"
      >
        Save changes
      </button>
    </form>
  );
}
