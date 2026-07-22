"use client";

import { useEffect, useState } from "react";

import CreateEntityForm from "@/components/create-entity-form";

type StoryOption = { id: string; name: string };
type EntityOption = { id: string; story_id: string; type: string; label: string };

type CreateEntityOverlayProps = {
  stories: StoryOption[];
  entities: EntityOption[];
  createEntityAction: (formData: FormData) => void | Promise<void>;
};

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
}

export default function CreateEntityOverlay({ stories, entities, createEntityAction }: CreateEntityOverlayProps) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        return;
      }

      if (event.key.toLowerCase() !== "n" || isTypingTarget(event.target) || stories.length === 0) {
        return;
      }

      event.preventDefault();
      setOpen(true);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, stories.length]);

  if (!open) {
    return null;
  }

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900/90 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs tracking-[0.24em] text-slate-400">NEW ENTITY</p>
            <h2 className="mt-2 text-lg font-medium text-slate-100">Add to your universe</h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="rounded-full px-2 py-1 text-slate-400 transition hover:text-slate-100"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        <CreateEntityForm
          createEntityAction={createEntityAction}
          stories={stories}
          entities={entities}
          defaultStoryId={stories.length === 1 ? stories[0].id : undefined}
        />
        <p className="mt-3 text-xs text-slate-500">Press N anytime to add another. Esc to close.</p>
      </div>
    </div>
  );
}
