"use client";

import { useEffect, useState } from "react";

import CreateEntityForm, { type EntityInitialValues } from "@/components/create-entity-form";

export const EDIT_ENTITY_EVENT = "helio-writer:edit-entity";

type StoryOption = { id: string; name: string };

type CreateEntityOverlayProps = {
  stories: StoryOption[];
  entities: EntityInitialValues[];
  createEntityAction: (formData: FormData) => void | Promise<void>;
  updateEntityAction: (formData: FormData) => void | Promise<void>;
};

export function EditEntityButton({ entityId, className }: { entityId: string; className?: string }) {
  return (
    <button
      type="button"
      onClick={(event) => {
        event.preventDefault();
        window.dispatchEvent(new CustomEvent(EDIT_ENTITY_EVENT, { detail: { entityId } }));
      }}
      className={className ?? "text-slate-500 transition hover:text-cyan-100"}
      aria-label="Edit entity"
    >
      ✎
    </button>
  );
}

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
}

export default function CreateEntityOverlay({ stories, entities, createEntityAction, updateEntityAction }: CreateEntityOverlayProps) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    const onEditEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ entityId?: string }>).detail;
      if (!detail?.entityId) {
        return;
      }
      setEditingId(detail.entityId);
      setOpen(true);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        setEditingId(null);
        return;
      }

      if (event.key.toLowerCase() !== "n" || isTypingTarget(event.target) || stories.length === 0) {
        return;
      }

      event.preventDefault();
      setEditingId(null);
      setOpen(true);
    };

    window.addEventListener(EDIT_ENTITY_EVENT, onEditEvent);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(EDIT_ENTITY_EVENT, onEditEvent);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, stories.length]);

  if (!open) {
    return null;
  }

  const editingEntity = editingId ? entities.find((entity) => entity.id === editingId) : undefined;

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
      <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900/90 p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs tracking-[0.24em] text-slate-400">{editingEntity ? "EDIT ENTITY" : "NEW ENTITY"}</p>
            <h2 className="mt-2 text-lg font-medium text-slate-100">
              {editingEntity ? editingEntity.label : "Add to your universe"}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setEditingId(null);
            }}
            className="rounded-full px-2 py-1 text-slate-400 transition hover:text-slate-100"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
        <CreateEntityForm
          formAction={editingEntity ? updateEntityAction : createEntityAction}
          stories={stories}
          entities={entities}
          defaultStoryId={stories.length === 1 ? stories[0].id : undefined}
          initialValues={editingEntity}
        />
        <p className="mt-3 text-xs text-slate-500">
          {editingEntity ? "Esc to close." : "Press N anytime to add another. Esc to close."}
        </p>
      </div>
    </div>
  );
}
