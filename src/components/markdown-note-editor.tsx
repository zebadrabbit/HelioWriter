"use client";

import CodeMirror from "@uiw/react-codemirror";
import { autocompletion } from "@codemirror/autocomplete";
import { markdown } from "@codemirror/lang-markdown";
import { EditorView } from "@codemirror/view";
import { useMemo, useState } from "react";

import { EDIT_ENTITY_EVENT } from "@/components/create-entity-overlay";
import { createLivePreviewExtension, wikiLinkCompletionSource, type WikiLinkTarget } from "@/lib/markdown-live-preview";

export type { WikiLinkTarget };

type MarkdownNoteEditorProps = {
  name: string;
  defaultValue: string;
  entityOptions: WikiLinkTarget[];
  onChange?: (value: string) => void;
  height?: string;
  onNavigateEntity?: (entityId: string) => void;
  onCreateEditor?: (view: EditorView) => void;
  readOnly?: boolean;
  label?: string | false;
};

export default function MarkdownNoteEditor({
  name,
  defaultValue,
  entityOptions,
  onChange,
  height = "200px",
  onNavigateEntity,
  onCreateEditor,
  readOnly = false,
  label = "Notes",
}: MarkdownNoteEditorProps) {
  const [value, setValue] = useState(defaultValue);

  const extensions = useMemo(
    () => [
      markdown(),
      EditorView.lineWrapping,
      autocompletion({ override: [wikiLinkCompletionSource(entityOptions)] }),
      ...createLivePreviewExtension(entityOptions, (entityId) => {
        if (onNavigateEntity) {
          onNavigateEntity(entityId);
        } else {
          window.dispatchEvent(new CustomEvent(EDIT_ENTITY_EVENT, { detail: { entityId } }));
        }
      }),
    ],
    // entityOptions is derived fresh from server data each render; re-creating
    // extensions when its identity changes is correct, not wasteful -- CM6
    // extensions are cheap to rebuild and this only happens on real data changes.
    [entityOptions, onNavigateEntity],
  );

  return (
    <label className="grid gap-1 text-xs uppercase tracking-[0.14em] text-slate-400">
      {label !== false && label}
      <div className="overflow-hidden rounded-lg border border-slate-700 bg-slate-950/60 normal-case text-slate-100">
        <CodeMirror
          value={value}
          height={height}
          theme="dark"
          readOnly={readOnly}
          basicSetup={{ lineNumbers: false, foldGutter: false }}
          extensions={extensions}
          onCreateEditor={onCreateEditor}
          onChange={(nextValue) => {
            setValue(nextValue);
            onChange?.(nextValue);
          }}
        />
      </div>
      {!readOnly && <input type="hidden" name={name} value={value} />}
    </label>
  );
}
