-- Per-story bloom intensity for the central theme's star glow.
alter table public.stories
  add column if not exists bloom_intensity double precision not null default 1;
