"use client";

import MarkdownNoteEditor, { type WikiLinkTarget } from "@/components/markdown-note-editor";
import { buildBeatSheet } from "@/lib/beat-sheet";
import type { RelationshipEdge } from "@/lib/entity-relationships";

type BeatSheetEntity = { id: string; story_id: string; type: string; label: string; notes: string; created_at: string };

type BeatSheetViewProps = {
  storyId: string;
  entities: BeatSheetEntity[];
  edges: RelationshipEdge[];
  entityOptions: WikiLinkTarget[];
  onNavigateEntity: (entityId: string) => void;
};

export default function BeatSheetView({ storyId, entities, edges, entityOptions, onNavigateEntity }: BeatSheetViewProps) {
  const plotEntities = entities
    .filter((entity) => entity.story_id === storyId && entity.type === "plot")
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  const ordered = buildBeatSheet(plotEntities, edges);

  if (ordered.length === 0) {
    return <p className="text-sm text-slate-500">No plot beats yet for this story.</p>;
  }

  return (
    <div className="grid gap-4">
      {ordered.map((beat, index) => (
        <div key={beat.id} className="grid gap-1">
          <h3 className="text-xs uppercase tracking-[0.14em] text-slate-400">
            {index + 1}. {beat.label}
          </h3>
          <MarkdownNoteEditor
            name={`beat_${beat.id}`}
            defaultValue={beat.notes}
            entityOptions={entityOptions}
            onNavigateEntity={onNavigateEntity}
            readOnly
            label={false}
          />
        </div>
      ))}
    </div>
  );
}
