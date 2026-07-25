export type TextSelection = { from: number; to: number };
export type TextEdit = { text: string; selection: TextSelection };

export function toggleWrap(doc: string, sel: TextSelection, marker: string, placeholder: string): TextEdit {
  const hasSelection = sel.to > sel.from;
  const selected = doc.slice(sel.from, sel.to);
  const before = doc.slice(Math.max(0, sel.from - marker.length), sel.from);
  const after = doc.slice(sel.to, sel.to + marker.length);

  if (hasSelection && before === marker && after === marker) {
    const text = doc.slice(0, sel.from - marker.length) + selected + doc.slice(sel.to + marker.length);
    return { text, selection: { from: sel.from - marker.length, to: sel.to - marker.length } };
  }

  const insertText = hasSelection ? selected : placeholder;
  const text = doc.slice(0, sel.from) + marker + insertText + marker + doc.slice(sel.to);
  const from = sel.from + marker.length;
  return { text, selection: { from, to: from + insertText.length } };
}

export function toggleLinePrefix(doc: string, sel: TextSelection, prefix: string): TextEdit {
  const blockStart = doc.lastIndexOf("\n", sel.from - 1) + 1;
  const searchFrom = Math.max(sel.to - 1, sel.from);
  const nextBreak = doc.indexOf("\n", searchFrom);
  const blockEnd = nextBreak === -1 ? doc.length : nextBreak;

  const block = doc.slice(blockStart, blockEnd);
  const lines = block.split("\n");
  const allPrefixed = lines.every((line) => line.startsWith(prefix));
  const newLines = lines.map((line) => (allPrefixed ? line.slice(prefix.length) : prefix + line));
  const newBlock = newLines.join("\n");

  const text = doc.slice(0, blockStart) + newBlock + doc.slice(blockEnd);
  const firstLineDelta = allPrefixed ? -prefix.length : prefix.length;
  const totalDelta = newBlock.length - block.length;

  return {
    text,
    selection: {
      from: Math.max(blockStart, sel.from + firstLineDelta),
      to: sel.to + totalDelta,
    },
  };
}

export function insertLink(doc: string, sel: TextSelection): TextEdit {
  const label = doc.slice(sel.from, sel.to) || "text";
  const insertText = `[${label}](url)`;
  const text = doc.slice(0, sel.from) + insertText + doc.slice(sel.to);
  const urlStart = sel.from + label.length + 3;
  return { text, selection: { from: urlStart, to: urlStart + 3 } };
}

export function insertWikiLink(doc: string, sel: TextSelection): TextEdit {
  const label = doc.slice(sel.from, sel.to) || "label";
  const insertText = `[[${label}]]`;
  const text = doc.slice(0, sel.from) + insertText + doc.slice(sel.to);
  const labelStart = sel.from + 2;
  return { text, selection: { from: labelStart, to: labelStart + label.length } };
}
