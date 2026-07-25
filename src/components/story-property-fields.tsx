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
