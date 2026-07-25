import { WIKI_LINK_LABEL } from "./wiki-links";

export type RelationshipEdge = { source_id: string; target_id: string; label: string | null };
export type EntityRef = { id: string; label: string };

export function getBacklinks(entityId: string, edges: RelationshipEdge[], entities: EntityRef[]): EntityRef[] {
  return edges
    .filter((edge) => edge.target_id === entityId && edge.label === WIKI_LINK_LABEL)
    .map((edge) => entities.find((entity) => entity.id === edge.source_id))
    .filter((entity): entity is EntityRef => Boolean(entity));
}

export type ManualRelationship = { label: string; otherLabel: string; direction: "incoming" | "outgoing" };

export function getManualRelationships(entityId: string, edges: RelationshipEdge[], entities: EntityRef[]): ManualRelationship[] {
  const relationships: ManualRelationship[] = [];
  for (const edge of edges) {
    if (edge.label === WIKI_LINK_LABEL) {
      continue;
    }
    if (edge.source_id === entityId) {
      const other = entities.find((entity) => entity.id === edge.target_id);
      if (other) {
        relationships.push({ label: edge.label ?? "related", otherLabel: other.label, direction: "outgoing" });
      }
    } else if (edge.target_id === entityId) {
      const other = entities.find((entity) => entity.id === edge.source_id);
      if (other) {
        relationships.push({ label: edge.label ?? "related", otherLabel: other.label, direction: "incoming" });
      }
    }
  }
  return relationships;
}
