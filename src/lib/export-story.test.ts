import { describe, expect, it } from "vitest";

import { buildStoryMarkdown } from "./export-story";

describe("buildStoryMarkdown", () => {
  it("groups entities by type, orders sections, and lists relationships", () => {
    const md = buildStoryMarkdown(
      { name: "LTTC-1", theme: "A dead signal, a cage, a bridge.", status: "active" },
      [
        { id: "r", parent_id: null, type: "character", label: "R.", notes: "Founder.", tags: [], status: "deceased", relevance: 0.95 },
        { id: "act1", parent_id: null, type: "plot", label: "Act I", notes: "", tags: ["act"], status: "active", relevance: 0.75 },
        { id: "lattice", parent_id: "r", type: "note", label: "The Lattice", notes: "Is the substrate.", tags: [], status: "active", relevance: 0.7 },
      ],
      [{ source_id: "r", target_id: "lattice", label: "built" }],
    );

    expect(md).toContain("# LTTC-1");
    expect(md.indexOf("## Plot")).toBeLessThan(md.indexOf("## Characters"));
    expect(md.indexOf("## Characters")).toBeLessThan(md.indexOf("## Notes"));
    expect(md).toContain("Orbiting: R.");
    expect(md).toContain("**R.** — built → **The Lattice**");
  });

  it("omits empty sections", () => {
    const md = buildStoryMarkdown({ name: "Empty", theme: "Nothing yet.", status: "active" }, [], []);
    expect(md).not.toContain("## Plot");
    expect(md).not.toContain("## Relationships");
  });
});
