export const WIKI_LINK_PATTERN = /\[\[([^\]]+)\]\]/g;

// Reserved entity_edges.label for wiki-link-sourced edges -- kept distinct
// from user-typed relationship labels (the "Connect entities" form) so
// syncing never touches an edge it didn't create itself. Lives here (rather
// than in actions.ts) so client components can import it too, since
// actions.ts is a "use server" module.
export const WIKI_LINK_LABEL = "linked";

export function parseWikiLinks(notes: string): string[] {
  return [...notes.matchAll(WIKI_LINK_PATTERN)]
    .map((match) => match[1].trim())
    .filter((label) => label.length > 0);
}

export type WikiLinkCandidate = { id: string; label: string };

export function resolveWikiLinkTargets(
  labels: string[],
  candidates: WikiLinkCandidate[],
  selfId?: string,
): string[] {
  const idByLabel = new Map<string, string>();
  for (const candidate of candidates) {
    if (candidate.id === selfId) {
      continue;
    }
    const key = candidate.label.trim().toLowerCase();
    if (!idByLabel.has(key)) {
      idByLabel.set(key, candidate.id);
    }
  }

  const resolved = new Set<string>();
  for (const label of labels) {
    const id = idByLabel.get(label.trim().toLowerCase());
    if (id) {
      resolved.add(id);
    }
  }
  return [...resolved];
}

export function diffWikiLinkEdges(
  currentTargetIds: string[],
  desiredTargetIds: string[],
): { toDelete: string[]; toInsert: string[] } {
  const current = new Set(currentTargetIds);
  const desired = new Set(desiredTargetIds);
  return {
    toDelete: currentTargetIds.filter((id) => !desired.has(id)),
    toInsert: desiredTargetIds.filter((id) => !current.has(id)),
  };
}
