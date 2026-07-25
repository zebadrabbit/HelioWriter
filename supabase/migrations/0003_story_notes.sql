-- Per-story markdown notes body (the story's own Obsidian-style note).
alter table public.stories
  add column if not exists notes text not null default '';
