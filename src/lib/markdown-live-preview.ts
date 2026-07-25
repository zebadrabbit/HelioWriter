import type { Completion, CompletionContext, CompletionResult } from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";

import { WIKI_LINK_PATTERN } from "./wiki-links";

export type WikiLinkTarget = { id: string; label: string };

const hiddenMark = Decoration.mark({ class: "cm-wiki-hidden" });
const headingMark = Decoration.mark({ class: "cm-wiki-heading" });
const boldMark = Decoration.mark({ class: "cm-wiki-bold" });
const italicMark = Decoration.mark({ class: "cm-wiki-italic" });
const linkMark = Decoration.mark({ class: "cm-wiki-link" });
const brokenLinkMark = Decoration.mark({ class: "cm-wiki-link-broken" });

const wikiLinkTheme = EditorView.baseTheme({
  ".cm-wiki-hidden": { display: "none" },
  ".cm-wiki-heading": { fontWeight: "700", fontSize: "1.15em" },
  ".cm-wiki-bold": { fontWeight: "700" },
  ".cm-wiki-italic": { fontStyle: "italic" },
  ".cm-wiki-link": {
    backgroundColor: "rgba(34, 211, 238, 0.15)",
    borderRadius: "4px",
    padding: "0 4px",
    color: "#67e8f9",
    cursor: "pointer",
  },
  ".cm-wiki-link-broken": {
    backgroundColor: "rgba(248, 113, 113, 0.12)",
    borderRadius: "4px",
    padding: "0 4px",
    color: "#fca5a5",
    borderBottom: "1px dashed #f87171",
    cursor: "default",
  },
});

type DecoSpec = { from: number; to: number; deco: Decoration };

const HEADING_NODE_NAMES = new Set([
  "ATXHeading1",
  "ATXHeading2",
  "ATXHeading3",
  "ATXHeading4",
  "ATXHeading5",
  "ATXHeading6",
]);

function buildDecorations(view: EditorView, labelSet: Set<string>): DecorationSet {
  const specs: DecoSpec[] = [];
  const cursorLine = view.state.doc.lineAt(view.state.selection.main.head).number;
  const tree = syntaxTree(view.state);

  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: (node) => {
        const isHeading = HEADING_NODE_NAMES.has(node.name);
        const isEmphasis = node.name === "StrongEmphasis" || node.name === "Emphasis";
        if (!isHeading && !isEmphasis) {
          return;
        }
        if (view.state.doc.lineAt(node.from).number === cursorLine) {
          return; // active line shows raw markdown
        }
        if (isHeading) {
          for (const markChild of node.node.getChildren("HeaderMark")) {
            specs.push({ from: markChild.from, to: Math.min(markChild.to + 1, node.to), deco: hiddenMark });
          }
          specs.push({ from: node.from, to: node.to, deco: headingMark });
        } else {
          for (const mark of node.node.getChildren("EmphasisMark")) {
            specs.push({ from: mark.from, to: mark.to, deco: hiddenMark });
          }
          specs.push({ from: node.from, to: node.to, deco: node.name === "StrongEmphasis" ? boldMark : italicMark });
        }
      },
    });

    const text = view.state.doc.sliceString(from, to);
    for (const match of text.matchAll(WIKI_LINK_PATTERN)) {
      const start = from + (match.index ?? 0);
      const end = start + match[0].length;
      if (view.state.doc.lineAt(start).number === cursorLine) {
        continue;
      }
      const resolved = labelSet.has(match[1].trim().toLowerCase());
      specs.push({ from: start, to: start + 2, deco: hiddenMark });
      specs.push({ from: start + 2, to: end - 2, deco: resolved ? linkMark : brokenLinkMark });
      specs.push({ from: end - 2, to: end, deco: hiddenMark });
    }
  }

  specs.sort((a, b) => a.from - b.from || a.to - b.to);
  const builder = new RangeSetBuilder<Decoration>();
  for (const spec of specs) {
    if (spec.from < spec.to) {
      builder.add(spec.from, spec.to, spec.deco);
    }
  }
  return builder.finish();
}

function livePreviewPlugin(entityOptions: WikiLinkTarget[]) {
  const labelSet = new Set(entityOptions.map((entity) => entity.label.trim().toLowerCase()));
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = buildDecorations(view, labelSet);
      }
      update(update: ViewUpdate) {
        if (update.docChanged || update.viewportChanged || update.selectionSet) {
          this.decorations = buildDecorations(update.view, labelSet);
        }
      }
    },
    { decorations: (instance) => instance.decorations },
  );
}

function wikiLinkClickHandler(entityOptions: WikiLinkTarget[], onNavigate: (entityId: string) => void) {
  return EditorView.domEventHandlers({
    click(event, view) {
      const target = event.target as HTMLElement;
      if (!target.classList.contains("cm-wiki-link")) {
        return false;
      }
      const pos = view.posAtDOM(target);
      const line = view.state.doc.lineAt(pos);
      const lineText = view.state.doc.sliceString(line.from, line.to);
      for (const match of lineText.matchAll(WIKI_LINK_PATTERN)) {
        const start = line.from + (match.index ?? 0);
        const end = start + match[0].length;
        if (pos < start || pos > end) {
          continue;
        }
        const label = match[1].trim().toLowerCase();
        const found = entityOptions.find((entity) => entity.label.trim().toLowerCase() === label);
        if (found) {
          onNavigate(found.id);
        }
        return true;
      }
      return false;
    },
  });
}

export function createLivePreviewExtension(entityOptions: WikiLinkTarget[], onNavigate: (entityId: string) => void) {
  return [wikiLinkTheme, livePreviewPlugin(entityOptions), wikiLinkClickHandler(entityOptions, onNavigate)];
}

export function wikiLinkCompletionSource(entityOptions: WikiLinkTarget[]) {
  return (context: CompletionContext): CompletionResult | null => {
    const match = context.matchBefore(/\[\[([^\]]*)$/);
    if (!match) {
      return null;
    }
    const query = match.text.slice(2).toLowerCase();
    const options = entityOptions
      .filter((entity) => entity.label.toLowerCase().includes(query))
      .slice(0, 20)
      .map((entity) => ({
        label: entity.label,
        apply(view: EditorView, _completion: Completion, from: number, to: number) {
          // basicSetup auto-closes `[[` with a matching `]]`, so if that pair
          // is already sitting right after the cursor, don't insert another
          // one -- just place the label and hop the cursor past the existing
          // brackets. Otherwise (no pre-existing closing brackets) fall back
          // to inserting the label plus `]]` ourselves.
          const alreadyClosed = view.state.sliceDoc(to, to + 2) === "]]";
          if (alreadyClosed) {
            view.dispatch({
              changes: { from, to, insert: entity.label },
              selection: { anchor: from + entity.label.length + 2 },
            });
            return;
          }
          view.dispatch({
            changes: { from, to, insert: `${entity.label}]]` },
            selection: { anchor: from + entity.label.length + 2 },
          });
        },
      }));
    return { from: match.from + 2, options, validFor: /^[^\]]*$/ };
  };
}
