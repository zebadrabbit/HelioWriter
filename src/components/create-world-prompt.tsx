"use client";

import { useEffect, useState } from "react";

export const OPEN_NEW_STORY_EVENT = "helio-writer:open-new-story";

type CreateWorldPromptProps = {
  showInitially: boolean;
  createStoryAction: (formData: FormData) => void | Promise<void>;
};

export function NewStoryButton() {
  return (
    <button
      type="button"
      onClick={() => window.dispatchEvent(new CustomEvent(OPEN_NEW_STORY_EVENT))}
      className="rounded-full border border-cyan-300/40 bg-cyan-300/10 px-4 py-2 text-sm text-cyan-100 transition hover:border-cyan-200"
    >
      New story
    </button>
  );
}

export default function CreateWorldPrompt({ showInitially, createStoryAction }: CreateWorldPromptProps) {
  const [open, setOpen] = useState(showInitially);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_NEW_STORY_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_NEW_STORY_EVENT, onOpen);
  }, []);

  if (!open) {
    return null;
  }

  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900/90 p-8 shadow-2xl">
        <p className="text-xs tracking-[0.24em] text-slate-400">NEW UNIVERSE</p>
        <h2 className="mt-3 text-2xl font-medium text-slate-100">What world do you want to create?</h2>
        <form action={createStoryAction} className="mt-6 grid gap-4">
          <textarea
            required
            autoFocus
            name="theme"
            rows={3}
            placeholder="A found family fighting to keep their ship flying one more year..."
            className="rounded-lg border border-slate-700 bg-slate-950/60 px-4 py-3 text-base text-slate-100 outline-none focus:border-cyan-300/60"
          />
          <div className="flex items-center justify-between gap-3">
            {showInitially ? null : (
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-full border border-slate-700 px-4 py-2 text-sm text-slate-300 transition hover:border-slate-500"
              >
                Cancel
              </button>
            )}
            <button
              type="submit"
              className="ml-auto rounded-full border border-cyan-300/50 bg-cyan-300/10 px-5 py-2 text-sm text-cyan-100 transition hover:border-cyan-200"
            >
              Create this world
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
