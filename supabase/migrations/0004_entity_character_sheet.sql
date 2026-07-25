-- supabase/migrations/0004_entity_character_sheet.sql
alter table public.entities
  add column character_sheet text not null default '';
