export type ExportStory = {
  name: string;
  theme: string;
  status: string;
  color: string;
  bloom_intensity: number;
  notes: string;
};

export type ExportEntity = {
  id: string;
  parent_id: string | null;
  type: string;
  label: string;
  notes: string;
  tags: string[];
  status: string;
  relevance: number;
  scale: number;
  color: string;
  character_sheet: string;
};

export type ExportEdge = {
  source_id: string;
  target_id: string;
  label: string | null;
};

const SECTION_TITLE: Record<string, string> = {
  plot: "Plot",
  character: "Characters",
  note: "Notes",
};
const SECTION_ORDER = ["plot", "character", "note"];

function entitySection(type: string, entities: ExportEntity[]) {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const items = entities
    .filter((entity) => entity.type === type)
    .sort((a, b) => b.relevance - a.relevance);

  if (items.length === 0) {
    return "";
  }

  const lines = [`## ${SECTION_TITLE[type] ?? type}`, ""];
  items.forEach((entity) => {
    lines.push(`### ${entity.label}`);
    const parent = entity.parent_id ? byId.get(entity.parent_id) : null;
    const meta = [
      `Status: ${entity.status}`,
      `Relevance: ${Math.round(entity.relevance * 100)}%`,
      `Scale: ${Math.round(entity.scale * 100)}%`,
      `Color: ${entity.color}`,
    ];
    if (parent) {
      meta.push(`Orbiting: ${parent.label}`);
    }
    if (entity.tags.length > 0) {
      meta.push(`Tags: ${entity.tags.join(", ")}`);
    }
    lines.push(meta.join(" · "));
    if (entity.notes.trim()) {
      lines.push("", entity.notes.trim());
    }
    if (entity.character_sheet.trim()) {
      // The sheet template uses `##` headings (Role/Motivation/...), which
      // would outrank this entity's own `###` heading; demote them two levels.
      lines.push("", "#### Character sheet", "", entity.character_sheet.trim().replace(/^#+/gm, "##$&"));
    }
    lines.push("");
  });

  return lines.join("\n");
}

function relationshipsSection(entities: ExportEntity[], edges: ExportEdge[]) {
  if (edges.length === 0) {
    return "";
  }

  const labelById = new Map(entities.map((entity) => [entity.id, entity.label]));
  const lines = ["## Relationships", ""];
  edges.forEach((edge) => {
    const source = labelById.get(edge.source_id) ?? "Unknown";
    const target = labelById.get(edge.target_id) ?? "Unknown";
    lines.push(`- **${source}** ${edge.label ? `— ${edge.label} →` : "→"} **${target}**`);
  });
  lines.push("");

  return lines.join("\n");
}

export function buildStoryMarkdown(story: ExportStory, entities: ExportEntity[], edges: ExportEdge[]) {
  const sections = [
    `# ${story.name}`,
    "",
    `*${story.theme}*`,
    "",
    `Status: ${story.status} · Color: ${story.color} · Bloom: ${story.bloom_intensity}`,
    "",
    ...(story.notes.trim() ? [story.notes.trim(), ""] : []),
    "---",
    "",
    ...SECTION_ORDER.map((type) => entitySection(type, entities)).filter(Boolean),
    relationshipsSection(entities, edges),
  ].filter(Boolean);

  return `${sections.join("\n")}\n`;
}
