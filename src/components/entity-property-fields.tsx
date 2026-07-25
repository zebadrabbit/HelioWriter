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
      <label className="grid min-w-0 gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
        Type
        <select
          name="type"
          defaultValue={type}
          className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm normal-case text-slate-100 outline-none focus:border-slate-500"
        >
          <option value="character">character</option>
          <option value="plot">plot</option>
          <option value="note">note</option>
        </select>
      </label>

      <label className="grid min-w-0 gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
        Tags
        <input
          name="tags"
          placeholder="Comma separated"
          defaultValue={tags.join(", ")}
          className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm normal-case text-slate-100 outline-none focus:border-slate-500"
        />
      </label>

      <div className="grid min-w-0 grid-cols-[auto_1fr] gap-3">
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
        <label className="grid min-w-0 gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
          Hex
          <input
            name="color"
            value={color}
            onChange={(event) => setColor(event.target.value)}
            onBlur={(event) => setColor(normalizeHexColor(event.target.value))}
            placeholder="#6aa3ff"
            className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none focus:border-slate-500"
          />
        </label>
      </div>

      <div className="grid min-w-0 grid-cols-2 gap-3">
        <label className="grid min-w-0 gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
          Relevance to theme
          <input
            type="range"
            name="relevance"
            min="0"
            max="1"
            step="0.05"
            value={relevance}
            onChange={(event) => setRelevance(event.target.value)}
            className="w-full"
          />
        </label>
        <label className="grid min-w-0 gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
          Importance (scale)
          <input
            type="range"
            name="scale"
            min="0"
            max="1"
            step="0.05"
            value={scale}
            onChange={(event) => setScale(event.target.value)}
            className="w-full"
          />
        </label>
      </div>

      <div className="grid min-w-0 gap-1">
        <select
          name="parent_id"
          disabled={parentDisabled}
          defaultValue={parentId ?? ""}
          className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 outline-none disabled:cursor-not-allowed disabled:opacity-60 focus:border-slate-500"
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
