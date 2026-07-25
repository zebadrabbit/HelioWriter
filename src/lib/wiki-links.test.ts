import { describe, expect, it } from "vitest";

import { diffWikiLinkEdges, parseWikiLinks, resolveWikiLinkTargets } from "./wiki-links";

describe("parseWikiLinks", () => {
  it("extracts closed wiki-links only", () => {
    expect(parseWikiLinks("Meets [[Bernard Kessler]] near [[The Lattice]].")).toEqual([
      "Bernard Kessler",
      "The Lattice",
    ]);
  });

  it("ignores unclosed brackets", () => {
    expect(parseWikiLinks("An open [[reference with no close")).toEqual([]);
  });

  it("trims whitespace inside the brackets and drops empty ones", () => {
    expect(parseWikiLinks("[[  Dot Reyes  ]] and [[   ]]")).toEqual(["Dot Reyes"]);
  });

  it("returns an empty array for notes with no links", () => {
    expect(parseWikiLinks("Just plain prose.")).toEqual([]);
  });
});

describe("resolveWikiLinkTargets", () => {
  const candidates = [
    { id: "1", label: "Bernard Kessler" },
    { id: "2", label: "Dot Reyes" },
    { id: "3", label: "dot reyes" }, // duplicate label, different case
  ];

  it("resolves labels case-insensitively", () => {
    expect(resolveWikiLinkTargets(["bernard kessler"], candidates)).toEqual(["1"]);
  });

  it("skips unresolved labels silently", () => {
    expect(resolveWikiLinkTargets(["Nobody Here"], candidates)).toEqual([]);
  });

  it("resolves a duplicate label to the first matching candidate", () => {
    expect(resolveWikiLinkTargets(["Dot Reyes"], candidates)).toEqual(["2"]);
  });

  it("excludes the selfId even if it would otherwise match", () => {
    expect(resolveWikiLinkTargets(["Bernard Kessler"], candidates, "1")).toEqual([]);
  });

  it("de-duplicates repeated labels resolving to the same id", () => {
    expect(resolveWikiLinkTargets(["Bernard Kessler", "bernard kessler"], candidates)).toEqual(["1"]);
  });
});

describe("diffWikiLinkEdges", () => {
  it("finds targets to delete and targets to insert", () => {
    expect(diffWikiLinkEdges(["a", "b"], ["b", "c"])).toEqual({
      toDelete: ["a"],
      toInsert: ["c"],
    });
  });

  it("returns empty arrays when nothing changed", () => {
    expect(diffWikiLinkEdges(["a", "b"], ["b", "a"])).toEqual({
      toDelete: [],
      toInsert: [],
    });
  });

  it("handles an empty desired set (all current targets get deleted)", () => {
    expect(diffWikiLinkEdges(["a"], [])).toEqual({ toDelete: ["a"], toInsert: [] });
  });
});
