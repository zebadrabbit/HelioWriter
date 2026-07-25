import { describe, expect, it } from "vitest";

import { CHARACTER_SHEET_TEMPLATE, defaultCharacterSheet } from "./character-sheet-template";

describe("defaultCharacterSheet", () => {
  it("returns the character sheet template for a character entity", () => {
    expect(defaultCharacterSheet("character")).toBe(CHARACTER_SHEET_TEMPLATE);
  });

  it("returns an empty string for non-character entity types", () => {
    expect(defaultCharacterSheet("plot")).toBe("");
    expect(defaultCharacterSheet("note")).toBe("");
  });
});
