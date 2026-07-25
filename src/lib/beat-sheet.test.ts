import { describe, expect, it } from "vitest";

import { buildBeatSheet } from "./beat-sheet";

const actOne = { id: "1", label: "Act I", notes: "opening" };
const actTwo = { id: "2", label: "Act II", notes: "middle" };
const actThree = { id: "3", label: "Act III", notes: "end" };

describe("buildBeatSheet", () => {
  it("orders a clean chain by following leads-into edges", () => {
    const edges = [
      { source_id: "1", target_id: "2", label: "leads into" },
      { source_id: "2", target_id: "3", label: "leads into" },
    ];
    expect(buildBeatSheet([actThree, actOne, actTwo], edges)).toEqual([actOne, actTwo, actThree]);
  });

  it("falls back to input order when there are no leads-into edges", () => {
    expect(buildBeatSheet([actOne, actTwo, actThree], [])).toEqual([actOne, actTwo, actThree]);
  });

  it("falls back to input order on a branch (one beat leads into two others)", () => {
    const edges = [
      { source_id: "1", target_id: "2", label: "leads into" },
      { source_id: "1", target_id: "3", label: "leads into" },
    ];
    expect(buildBeatSheet([actOne, actTwo, actThree], edges)).toEqual([actOne, actTwo, actThree]);
  });

  it("falls back to input order on a cycle", () => {
    const edges = [
      { source_id: "1", target_id: "2", label: "leads into" },
      { source_id: "2", target_id: "1", label: "leads into" },
    ];
    expect(buildBeatSheet([actOne, actTwo], edges)).toEqual([actOne, actTwo]);
  });

  it("falls back to input order when a beat has no leads-into edge at all", () => {
    const edges = [{ source_id: "1", target_id: "2", label: "leads into" }];
    expect(buildBeatSheet([actOne, actTwo, actThree], edges)).toEqual([actOne, actTwo, actThree]);
  });

  it("ignores edges with a different label", () => {
    const edges = [{ source_id: "1", target_id: "2", label: "mentors" }];
    expect(buildBeatSheet([actOne, actTwo], edges)).toEqual([actOne, actTwo]);
  });

  it("handles a single beat with no edges", () => {
    expect(buildBeatSheet([actOne], [])).toEqual([actOne]);
  });

  it("handles an empty list", () => {
    expect(buildBeatSheet([], [])).toEqual([]);
  });
});
