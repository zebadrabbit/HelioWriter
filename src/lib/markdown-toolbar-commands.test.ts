import { describe, expect, it } from "vitest";

import { insertLink, insertWikiLink, toggleLinePrefix, toggleWrap } from "./markdown-toolbar-commands";

describe("toggleWrap", () => {
  it("wraps a selection with the marker", () => {
    const result = toggleWrap("hello world", { from: 0, to: 5 }, "**", "bold");
    expect(result.text).toBe("**hello** world");
    expect(result.selection).toEqual({ from: 2, to: 7 });
  });

  it("inserts a placeholder and selects it when nothing is selected", () => {
    const result = toggleWrap("", { from: 0, to: 0 }, "**", "bold");
    expect(result.text).toBe("**bold**");
    expect(result.selection).toEqual({ from: 2, to: 6 });
  });

  it("unwraps an already-wrapped selection", () => {
    const result = toggleWrap("**hello** world", { from: 2, to: 7 }, "**", "bold");
    expect(result.text).toBe("hello world");
    expect(result.selection).toEqual({ from: 0, to: 5 });
  });
});

describe("toggleLinePrefix", () => {
  it("adds a prefix to the current line", () => {
    const result = toggleLinePrefix("hello", { from: 2, to: 2 }, "# ");
    expect(result.text).toBe("# hello");
    expect(result.selection).toEqual({ from: 4, to: 4 });
  });

  it("removes the prefix when already present", () => {
    const result = toggleLinePrefix("# hello", { from: 4, to: 4 }, "# ");
    expect(result.text).toBe("hello");
    expect(result.selection).toEqual({ from: 2, to: 2 });
  });

  it("applies the prefix to every line touched by a multi-line selection", () => {
    const result = toggleLinePrefix("one\ntwo\nthree", { from: 0, to: 7 }, "- ");
    expect(result.text).toBe("- one\n- two\nthree");
  });
});

describe("insertLink", () => {
  it("wraps the selection as link text and selects the url placeholder", () => {
    const result = insertLink("see here", { from: 4, to: 8 });
    expect(result.text).toBe("see [here](url)");
    expect(result.selection).toEqual({ from: 11, to: 14 });
  });

  it("uses a placeholder label when nothing is selected", () => {
    const result = insertLink("", { from: 0, to: 0 });
    expect(result.text).toBe("[text](url)");
  });
});

describe("insertWikiLink", () => {
  it("wraps the selection in double brackets and selects the label", () => {
    const result = insertWikiLink("Elle Voss", { from: 0, to: 9 });
    expect(result.text).toBe("[[Elle Voss]]");
    expect(result.selection).toEqual({ from: 2, to: 11 });
  });

  it("uses a placeholder label when nothing is selected", () => {
    const result = insertWikiLink("", { from: 0, to: 0 });
    expect(result.text).toBe("[[label]]");
  });
});
