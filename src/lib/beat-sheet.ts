import type { RelationshipEdge } from "./entity-relationships";

export const LEADS_INTO_LABEL = "leads into";

export type BeatEntity = { id: string; label: string; notes: string };

export function buildBeatSheet(plotEntities: BeatEntity[], edges: RelationshipEdge[]): BeatEntity[] {
  const idSet = new Set(plotEntities.map((entity) => entity.id));
  const chainEdges = edges.filter(
    (edge) => edge.label?.trim().toLowerCase() === LEADS_INTO_LABEL && idSet.has(edge.source_id) && idSet.has(edge.target_id),
  );

  const nextById = new Map<string, string>();
  const hasIncoming = new Set<string>();
  for (const edge of chainEdges) {
    if (nextById.has(edge.source_id)) {
      // More than one outgoing "leads into" edge from the same beat -- not
      // a clean chain, fall back below rather than guessing which branch.
      return plotEntities;
    }
    nextById.set(edge.source_id, edge.target_id);
    hasIncoming.add(edge.target_id);
  }

  const heads = plotEntities.filter((entity) => !hasIncoming.has(entity.id));
  if (heads.length !== 1) {
    return plotEntities;
  }

  const byId = new Map(plotEntities.map((entity) => [entity.id, entity]));
  const ordered: BeatEntity[] = [];
  const visited = new Set<string>();
  let current: string | undefined = heads[0].id;

  while (current !== undefined && !visited.has(current)) {
    visited.add(current);
    const entity = byId.get(current);
    if (!entity) {
      break;
    }
    ordered.push(entity);
    current = nextById.get(current);
  }

  if (ordered.length !== plotEntities.length) {
    // A cycle, or a beat unreachable from the single head -- fall back
    // rather than silently dropping beats from the view.
    return plotEntities;
  }

  return ordered;
}
