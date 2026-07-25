"use client";

import { Maximize2 } from "lucide-react";
import { useEffect, useState } from "react";
import { OPEN_EVENT } from "helioverse";

import CreateEntityForm, { type EntityInitialValues } from "@/components/create-entity-form";
import EntityWorkspace from "@/components/entity-workspace";

export const EDIT_ENTITY_EVENT = "helio-writer:edit-entity";

type StoryOption = {
  id: string;
  name: string;
  theme: string;
  status: string;
  color: string;
  bloom_intensity: number;
  notes: string;
};

type EdgeOption = { source_id: string; target_id: string; label: string | null };

type CreateEntityOverlayProps = {
  stories: StoryOption[];
  entities: EntityInitialValues[];
  edges: EdgeOption[];
  createEntityAction: (formData: FormData) => void | Promise<void>;
  updateEntityAction: (formData: FormData) => void | Promise<void>;
  updateStoryAction: (formData: FormData) => void | Promise<void>;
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

export default function CreateEntityOverlay({ stories, entities, edges, createEntityAction, updateEntityAction, updateStoryAction }: CreateEntityOverlayProps) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const onEditEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ entityId?: string }>).detail;
      if (!detail?.entityId) {
        return;
      }
      setEditingId(detail.entityId);
      setOpen(true);
    };

    const onOpenTarget = (event: Event) => {
      const detail = (event as CustomEvent<{ bodyId?: string; tier?: string }>).detail;
      // The story/theme (root tier) has no edit form yet -- only entities do.
      if (!detail?.bodyId || detail.tier === "root") {
        return;
      }
      // Body ids are namespaced as `entity:<uuid>` (see page.tsx) to avoid
      // colliding with story ids in the shared id space -- strip that back
      // off to match the bare uuid the entities list is keyed by.
      const entityId = detail.bodyId.startsWith("entity:") ? detail.bodyId.slice("entity:".length) : detail.bodyId;
      setEditingId(entityId);
      setOpen(true);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        if (event.defaultPrevented) {
          return;
        }
        setOpen(false);
        setEditingId(null);
        setExpanded(false);
        return;
      }

      if (event.key.toLowerCase() !== "n" || isTypingTarget(event.target) || stories.length === 0) {
        return;
      }

      event.preventDefault();
      setEditingId(null);
      setOpen(true);
      setExpanded(false);
    };

    window.addEventListener(EDIT_ENTITY_EVENT, onEditEvent);
    window.addEventListener(OPEN_EVENT, onOpenTarget);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener(EDIT_ENTITY_EVENT, onEditEvent);
      window.removeEventListener(OPEN_EVENT, onOpenTarget);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, stories.length]);

  if (!open) {
    return null;
  }

  const editingEntity = editingId ? entities.find((entity) => entity.id === editingId) : undefined;

  if (expanded && editingEntity) {
    const editingStory = stories.find((story) => story.id === editingEntity.story_id);
    if (editingStory) {
      return (
        <EntityWorkspace
          key={editingId}
          story={editingStory}
          entities={entities.filter((entity) => entity.story_id === editingEntity.story_id)}
          edges={edges}
          initialSelection={{ kind: "entity", id: editingEntity.id }}
          updateEntityAction={updateEntityAction}
          updateStoryAction={updateStoryAction}
          onCollapse={() => setExpanded(false)}
        />
      );
    }
  }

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
          <div className="flex items-center gap-1">
            {editingEntity && (
              <button
                type="button"
                onClick={() => setExpanded(true)}
                className="rounded-full p-1.5 text-slate-400 transition hover:text-slate-100"
                aria-label="Open full editor"
                title="Open full editor"
              >
                <Maximize2 className="h-4 w-4" aria-hidden />
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setOpen(false);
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
        <CreateEntityForm
          key={editingId ?? "new"}
          formAction={editingEntity ? updateEntityAction : createEntityAction}
          stories={stories}
          entities={entities}
          edges={edges}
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
