"use client";

import type { EditorView } from "@codemirror/view";
import { EditorSelection } from "@codemirror/state";
import { Bold, Brackets, Heading1, Heading2, Heading3, Italic, Link, List, ListOrdered, Quote } from "lucide-react";
import type { RefObject } from "react";

import {
  insertLink,
  insertWikiLink,
  toggleLinePrefix,
  toggleWrap,
  type TextEdit,
  type TextSelection,
} from "@/lib/markdown-toolbar-commands";

type MarkdownToolbarProps = {
  viewRef: RefObject<EditorView | null>;
};

const BUTTONS: Array<{ label: string; icon: typeof Bold; apply: (doc: string, sel: TextSelection) => TextEdit }> = [
  { label: "Bold", icon: Bold, apply: (doc, sel) => toggleWrap(doc, sel, "**", "bold") },
  { label: "Italic", icon: Italic, apply: (doc, sel) => toggleWrap(doc, sel, "*", "italic") },
  { label: "Heading 1", icon: Heading1, apply: (doc, sel) => toggleLinePrefix(doc, sel, "# ") },
  { label: "Heading 2", icon: Heading2, apply: (doc, sel) => toggleLinePrefix(doc, sel, "## ") },
  { label: "Heading 3", icon: Heading3, apply: (doc, sel) => toggleLinePrefix(doc, sel, "### ") },
  { label: "Bullet list", icon: List, apply: (doc, sel) => toggleLinePrefix(doc, sel, "- ") },
  { label: "Numbered list", icon: ListOrdered, apply: (doc, sel) => toggleLinePrefix(doc, sel, "1. ") },
  { label: "Blockquote", icon: Quote, apply: (doc, sel) => toggleLinePrefix(doc, sel, "> ") },
  { label: "Link", icon: Link, apply: (doc, sel) => insertLink(doc, sel) },
  { label: "Wiki-link", icon: Brackets, apply: (doc, sel) => insertWikiLink(doc, sel) },
];

export default function MarkdownToolbar({ viewRef }: MarkdownToolbarProps) {
  return (
    <div className="flex flex-wrap gap-1 rounded-lg border border-slate-800 bg-slate-900/60 p-1">
      {BUTTONS.map(({ label, icon: Icon, apply }) => (
        <button
          key={label}
          type="button"
          aria-label={label}
          title={label}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => {
            const view = viewRef.current;
            if (!view) {
              return;
            }
            const doc = view.state.doc.toString();
            const sel = view.state.selection.main;
            const edit = apply(doc, { from: sel.from, to: sel.to });
            view.dispatch({
              changes: { from: 0, to: doc.length, insert: edit.text },
              selection: EditorSelection.single(edit.selection.from, edit.selection.to),
            });
            view.focus();
          }}
          className="rounded-md p-1.5 text-slate-300 transition hover:bg-slate-800 hover:text-slate-100"
        >
          <Icon className="h-4 w-4" aria-hidden />
        </button>
      ))}
    </div>
  );
}
