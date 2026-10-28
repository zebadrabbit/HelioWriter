import { describe, expect, it } from "vitest";

import { buildStoryMarkdown } from "./export-story";

describe("buildStoryMarkdown", () => {
  it("groups entities by type, orders sections, and lists relationships", () => {
    const md = buildStoryMarkdown(
      { name: "LTTC-1", theme: "A dead signal, a cage, a bridge.", status: "active", color: "#6aa3ff", bloom_intensity: 1.5, notes: "Story-level notes." },
      [
        { id: "r", parent_id: null, type: "character", label: "R.", notes: "Founder.", tags: [], status: "deceased", relevance: 0.95, scale: 0.8, color: "#ff0000", character_sheet: "## Role\n\nFounder of the Lattice.\n" },
        { id: "act1", parent_id: null, type: "plot", label: "Act I", notes: "", tags: ["act"], status: "active", relevance: 0.75, scale: 0.5, color: "#6aa3ff", character_sheet: "" },
        { id: "lattice", parent_id: "r", type: "note", label: "The Lattice", notes: "Is the substrate.", tags: [], status: "active", relevance: 0.7, scale: 0.5, color: "#6aa3ff", character_sheet: "" },
      ],
      [{ source_id: "r", target_id: "lattice", label: "built" }],
    );

    expect(md).toContain("# LTTC-1");
    expect(md.indexOf("## Plot")).toBeLessThan(md.indexOf("## Characters"));
    expect(md.indexOf("## Characters")).toBeLessThan(md.indexOf("## Notes"));
    expect(md).toContain("Orbiting: R.");
    expect(md).toContain("**R.** — built → **The Lattice**");
  });

  it("includes story notes/color/bloom and entity scale/color/character sheet", () => {
    const md = buildStoryMarkdown(
      { name: "LTTC-1", theme: "Theme.", status: "active", color: "#6aa3ff", bloom_intensity: 1.5, notes: "Story-level notes." },
      [{ id: "r", parent_id: null, type: "character", label: "R.", notes: "", tags: [], status: "active", relevance: 0.95, scale: 0.8, color: "#ff0000", character_sheet: "## Role\n\nFounder.\n" }],
      [],
    );

    expect(md).toContain("Status: active · Color: #6aa3ff · Bloom: 1.5");
    expect(md.indexOf("Story-level notes.")).toBeLessThan(md.indexOf("---"));
    expect(md).toContain("Scale: 80% · Color: #ff0000");
    expect(md).toContain("#### Character sheet\n\n#### Role\n\nFounder.");
  });

  it("omits empty sections", () => {
    const md = buildStoryMarkdown({ name: "Empty", theme: "Nothing yet.", status: "active", color: "#6aa3ff", bloom_intensity: 1, notes: "" }, [], []);
    expect(md).not.toContain("## Plot");
    expect(md).not.toContain("## Relationships");
  });
});
