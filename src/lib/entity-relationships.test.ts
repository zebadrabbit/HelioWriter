import { describe, expect, it } from "vitest";

import { getBacklinks, getManualRelationships } from "./entity-relationships";

const entities = [
  { id: "a", label: "Bernard Kessler" },
  { id: "b", label: "Dot Reyes" },
  { id: "c", label: "The Lattice" },
];

describe("getBacklinks", () => {
  it("returns entities that link to the target via a wiki-link edge", () => {
    const edges = [{ source_id: "a", target_id: "c", label: "linked" }];
    expect(getBacklinks("c", edges, entities)).toEqual([{ id: "a", label: "Bernard Kessler" }]);
  });

  it("ignores edges with a different label", () => {
    const edges = [{ source_id: "a", target_id: "c", label: "mentors" }];
    expect(getBacklinks("c", edges, entities)).toEqual([]);
  });

  it("ignores edges not targeting this entity", () => {
    const edges = [{ source_id: "a", target_id: "b", label: "linked" }];
    expect(getBacklinks("c", edges, entities)).toEqual([]);
  });

  it("drops a backlink whose source entity no longer exists", () => {
    const edges = [{ source_id: "missing", target_id: "c", label: "linked" }];
    expect(getBacklinks("c", edges, entities)).toEqual([]);
  });
});

describe("getManualRelationships", () => {
  it("returns an outgoing relationship when this entity is the source", () => {
    const edges = [{ source_id: "a", target_id: "b", label: "mentors" }];
    expect(getManualRelationships("a", edges, entities)).toEqual([
      { label: "mentors", otherLabel: "Dot Reyes", direction: "outgoing" },
    ]);
  });

  it("returns an incoming relationship when this entity is the target", () => {
    const edges = [{ source_id: "a", target_id: "b", label: "mentors" }];
    expect(getManualRelationships("b", edges, entities)).toEqual([
      { label: "mentors", otherLabel: "Bernard Kessler", direction: "incoming" },
    ]);
  });

  it("excludes wiki-link-labeled edges", () => {
    const edges = [{ source_id: "a", target_id: "b", label: "linked" }];
    expect(getManualRelationships("a", edges, entities)).toEqual([]);
  });

  it("falls back to 'related' for a null label", () => {
    const edges = [{ source_id: "a", target_id: "b", label: null }];
    expect(getManualRelationships("a", edges, entities)).toEqual([
      { label: "related", otherLabel: "Dot Reyes", direction: "outgoing" },
    ]);
  });

  it("drops a relationship whose other-side entity no longer exists", () => {
    const edges = [{ source_id: "a", target_id: "missing", label: "mentors" }];
    expect(getManualRelationships("a", edges, entities)).toEqual([]);
  });

  it("ignores edges not touching this entity at all", () => {
    const edges = [{ source_id: "a", target_id: "b", label: "mentors" }];
    expect(getManualRelationships("c", edges, entities)).toEqual([]);
  });
});
