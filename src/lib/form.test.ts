import { describe, expect, it } from "vitest";

import { asString, coerceType, coerceUnitInterval } from "./form";

describe("form helpers", () => {
  it("trims strings and normalizes non-strings", () => {
    expect(asString("  Nova  ")).toBe("Nova");
    expect(asString(null)).toBe("");
  });

  it("coerces entity types safely", () => {
    expect(coerceType("plot")).toBe("plot");
    expect(coerceType("something-else")).toBe("character");
  });

  it("clamps relevance/scale into 0..1", () => {
    expect(coerceUnitInterval("0.7", 0.5)).toBe(0.7);
    expect(coerceUnitInterval("2", 0.5)).toBe(1);
    expect(coerceUnitInterval("-1", 0.5)).toBe(0);
    expect(coerceUnitInterval("nope", 0.5)).toBe(0.5);
  });
});
