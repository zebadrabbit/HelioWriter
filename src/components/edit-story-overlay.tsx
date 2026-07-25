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

type EditStoryOverlayProps = {
  stories: StoryInitialValues[];
  entities: (ExportEntity & { story_id: string })[];
  edges: ExportEdge[];
  updateStoryAction: (formData: FormData) => void | Promise<void>;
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

function normalizeHexColor(value: string) {
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return "#6aa3ff";
}

export default function EditStoryOverlay({ stories, entities, edges, updateStoryAction }: EditStoryOverlayProps) {
  const [editingId, setEditingId] = useState<string | null>(null);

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
              disabled
              className="cursor-not-allowed rounded-full p-1.5 text-slate-600"
              aria-label="Open full editor (coming soon)"
              title="Open full editor — this will grow into the hub for the whole story"
            >
              <Maximize2 className="h-4 w-4" aria-hidden />
            </button>
            <button
              type="button"
              onClick={() => setEditingId(null)}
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
  const [color, setColor] = useState(story.color);
  const [bloomIntensity, setBloomIntensity] = useState(story.bloom_intensity);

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
          defaultValue={story.status}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm normal-case text-slate-100 outline-none focus:border-slate-500"
        >
          <option value="active">active</option>
          <option value="paused">paused</option>
          <option value="discovery">discovery</option>
          <option value="complete">complete</option>
        </select>
      </label>

      <button
        type="submit"
        className="rounded-full border border-slate-600 px-4 py-2 text-sm text-slate-100 transition hover:border-slate-300"
      >
        Save changes
      </button>
    </form>
  );
}
