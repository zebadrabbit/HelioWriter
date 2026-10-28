-- Per-entity structured character sheet (markdown; blank for non-characters).
alter table public.entities
  add column if not exists character_sheet text not null default '';
