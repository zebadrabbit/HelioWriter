"use client";

import { useMemo, useState } from "react";

import EntityPropertyFields from "@/components/entity-property-fields";
import MarkdownNoteEditor from "@/components/markdown-note-editor";
import { WIKI_LINK_LABEL } from "@/lib/wiki-links";

type EdgeOption = { source_id: string; target_id: string; label: string | null };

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

export type EntityInitialValues = {
  id: string;
  story_id: string;
  type: string;
  label: string;
  notes: string;
  tags: string[];
  color: string;
  parent_id: string | null;
  relevance: number;
  scale: number;
};

type CreateEntityFormProps = {
  stories: StoryOption[];
  entities: EntityOption[];
  edges?: EdgeOption[];
  formAction: (formData: FormData) => void | Promise<void>;
  defaultStoryId?: string;
  initialValues?: EntityInitialValues;
};

export default function CreateEntityForm({ stories, entities, edges = [], formAction, defaultStoryId, initialValues }: CreateEntityFormProps) {
  const isEditing = Boolean(initialValues);
  const [storyId, setStoryId] = useState(initialValues?.story_id ?? defaultStoryId ?? "");

  const parentCandidates = useMemo(
    () => entities.filter((entity) => entity.story_id === storyId && entity.id !== initialValues?.id),
    [entities, storyId, initialValues?.id],
  );

  const entityOptions = useMemo(
    () =>
      entities
        .filter((entity) => entity.story_id === storyId && entity.id !== initialValues?.id)
        .map((entity) => ({ id: entity.id, label: entity.label })),
    [entities, storyId, initialValues?.id],
  );

  return (
    <form action={formAction} className="mt-3 grid gap-3">
      {isEditing && <input type="hidden" name="entity_id" value={initialValues!.id} />}
      <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
        Story
        <select
          required
          name="story_id"
          value={storyId}
          onChange={(event) => setStoryId(event.target.value)}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm normal-case text-slate-100 outline-none focus:border-slate-500"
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
      </label>

      <EntityPropertyFields
        type={initialValues?.type ?? "character"}
        tags={initialValues?.tags ?? []}
        color={initialValues?.color ?? "#6aa3ff"}
        relevance={initialValues?.relevance ?? 0.5}
        scale={initialValues?.scale ?? 0.5}
        parentId={initialValues?.parent_id ?? null}
        parentCandidates={parentCandidates}
        parentDisabled={!storyId}
      />

      <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
        Name
        <input
          required
          autoFocus
          name="label"
          placeholder="e.g. Bernard Kessler"
          defaultValue={initialValues?.label}
          className="rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm normal-case text-slate-100 outline-none focus:border-slate-500"
        />
      </label>

      <MarkdownNoteEditor name="notes" defaultValue={initialValues?.notes ?? ""} entityOptions={entityOptions} />

      {initialValues && (() => {
        const backlinks = edges
          .filter((edge) => edge.target_id === initialValues.id && edge.label === WIKI_LINK_LABEL)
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

      <button
        type="submit"
        className="rounded-full border border-slate-600 px-4 py-2 text-sm text-slate-100 transition hover:border-slate-300"
      >
        {isEditing ? "Save changes" : "Add entity"}
      </button>
    </form>
  );
}
