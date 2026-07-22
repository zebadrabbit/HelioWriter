"use client";

import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

export type SearchItem = {
  id: string;
  label: string;
  type: string;
  storyName?: string;
  focusHref: string;
};

type UniverseSearchProps = {
  items: SearchItem[];
};

function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable;
}

export default function UniverseSearch({ items }: UniverseSearchProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultRefs = useRef<Array<HTMLAnchorElement | null>>([]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return [];
    }
    return items.filter((item) => item.label.toLowerCase().includes(q)).slice(0, 8);
  }, [items, query]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "/" && !isTypingTarget(event.target)) {
        event.preventDefault();
        inputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setQuery("");
      inputRef.current?.blur();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      resultRefs.current[activeIndex]?.click();
    }
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 top-4 z-30 flex justify-center px-4">
      <div className="pointer-events-auto w-full max-w-md">
        <div className="flex items-center gap-2 rounded-full border border-slate-700/70 bg-slate-950/60 px-4 py-2 shadow-lg backdrop-blur-md">
          <Search className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />
          <input
            ref={inputRef}
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Search your universe..."
            className="w-full bg-transparent text-sm text-slate-100 outline-none placeholder:text-slate-500"
          />
          {!query && (
            <kbd className="shrink-0 rounded border border-slate-700 px-1.5 py-0.5 text-[10px] text-slate-500">/</kbd>
          )}
        </div>

        {results.length > 0 && (
          <div className="mt-2 overflow-hidden rounded-xl border border-slate-700/70 bg-slate-950/80 shadow-xl backdrop-blur-md">
            {results.map((item, index) => (
              <a
                key={item.id}
                ref={(el) => {
                  resultRefs.current[index] = el;
                }}
                href={item.focusHref}
                onClick={() => setQuery("")}
                className={[
                  "flex items-center justify-between gap-2 px-4 py-2 text-sm transition",
                  index === activeIndex ? "bg-cyan-200/10 text-cyan-100" : "text-slate-200 hover:bg-slate-800/60",
                ].join(" ")}
              >
                <span className="truncate">{item.label}</span>
                <span className="shrink-0 text-[11px] tracking-[0.1em] text-slate-500">
                  {item.type}
                  {item.storyName ? ` · ${item.storyName}` : ""}
                </span>
              </a>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
