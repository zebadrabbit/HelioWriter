"use client";

import { useMemo, useState } from "react";

type StoryOption = {
  id: string;
  name: string;
};

type EntityOption = {
  id: string;
  story_id: string;
  type: string;
  label: string;
};

type CreateEntityFormProps = {
  stories: StoryOption[];
  entities: EntityOption[];
  createEntityAction: (formData: FormData) => void | Promise<void>;
  defaultStoryId?: string;
};

function normalizeHexColor(value: string) {
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toLowerCase();
  }
  return "#6aa3ff";
}

export default function CreateEntityForm({ stories, entities, createEntityAction, defaultStoryId }: CreateEntityFormProps) {
  const [storyId, setStoryId] = useState(defaultStoryId ?? "");
  const [color, setColor] = useState("#6aa3ff");
  const [relevance, setRelevance] = useState("0.5");
  const [scale, setScale] = useState("0.5");

  const parentCandidates = useMemo(
    () => entities.filter((entity) => entity.story_id === storyId),
    [entities, storyId],
  );

  return (
    <form action={createEntityAction} className="mt-3 grid gap-3">
      <select
        required
        name="story_id"
        value={storyId}
        onChange={(event) => setStoryId(event.target.value)}
        className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
      >
        <option value="" disabled>
          Select story
        </option>
        {stories.map((story) => (
          <option key={story.id} value={story.id}>
            {story.name}
          </option>
        ))}
      </select>

      <select
        name="type"
        defaultValue="character"
        className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
      >
        <option value="character">character</option>
        <option value="plot">plot</option>
        <option value="note">note</option>
      </select>

      <input
        required
        autoFocus
        name="label"
        placeholder="Name"
        className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
      />

      <textarea
        name="notes"
        placeholder="Notes / description"
        rows={3}
        className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
      />

      <input
        name="tags"
        placeholder="Tags (comma separated)"
        className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
      />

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
          disabled={!storyId}
          defaultValue=""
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

      <button
        type="submit"
        className="rounded-full border border-slate-600 px-4 py-2 text-sm text-slate-100 transition hover:border-slate-300"
      >
        Add entity
      </button>
    </form>
  );
}
