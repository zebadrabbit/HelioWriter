-- HelioWriter schema migration
--
-- Mirrors Heliospheric's systems/nodes/edges pattern with story-writing
-- terminology. Idempotent so it is safe to read, review, and replay.

create extension if not exists pgcrypto;

-- Stories: one solar system per story, owned by one authenticated user.
create table if not exists public.stories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  theme text not null,
  status text not null default 'active',
  color text not null default '#6aa3ff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Entities: characters, plots, and notes orbiting a story's theme.
create table if not exists public.entities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  story_id uuid not null references public.stories(id) on delete cascade,
  type text not null check (type in ('character', 'plot', 'note')),
  label text not null,
  notes text not null default '',
  tags text[] not null default '{}',
  status text not null default 'active',
  relevance double precision not null default 0.5,
  scale double precision not null default 0.5,
  color text not null default '#6aa3ff',
  parent_id uuid references public.entities(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Entity edges: generic labeled relationships between entities.
create table if not exists public.entity_edges (
  id uuid primary key default gen_random_uuid(),
  source_id uuid not null references public.entities(id) on delete cascade,
  target_id uuid not null references public.entities(id) on delete cascade,
  label text,
  created_at timestamptz not null default now(),
  constraint entity_edges_unique unique (source_id, target_id, label)
);

create index if not exists stories_user_idx on public.stories(user_id);
create index if not exists entities_user_idx on public.entities(user_id);
create index if not exists entities_story_idx on public.entities(story_id);
create index if not exists entities_parent_idx on public.entities(parent_id);
create index if not exists entity_edges_source_idx on public.entity_edges(source_id);
create index if not exists entity_edges_target_idx on public.entity_edges(target_id);

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists touch_stories_updated_at on public.stories;
create trigger touch_stories_updated_at
before update on public.stories
for each row
execute function public.touch_updated_at();

drop trigger if exists touch_entities_updated_at on public.entities;
create trigger touch_entities_updated_at
before update on public.entities
for each row
execute function public.touch_updated_at();

alter table public.stories enable row level security;
alter table public.entities enable row level security;
alter table public.entity_edges enable row level security;

-- Stories policies.
drop policy if exists "stories_owner_select" on public.stories;
create policy "stories_owner_select"
on public.stories for select
using (auth.uid() = user_id);

drop policy if exists "stories_owner_insert" on public.stories;
create policy "stories_owner_insert"
on public.stories for insert
with check (auth.uid() = user_id);

drop policy if exists "stories_owner_update" on public.stories;
create policy "stories_owner_update"
on public.stories for update
using (auth.uid() = user_id)
with check (auth.uid() = user_id);

drop policy if exists "stories_owner_delete" on public.stories;
create policy "stories_owner_delete"
on public.stories for delete
using (auth.uid() = user_id);

-- Entities policies: access is scoped through the parent story ownership.
drop policy if exists "entities_owner_select" on public.entities;
create policy "entities_owner_select"
on public.entities for select
using (
  auth.uid() = user_id
  and exists (
    select 1
    from public.stories s
    where s.id = story_id
      and s.user_id = auth.uid()
  )
);

drop policy if exists "entities_owner_insert" on public.entities;
create policy "entities_owner_insert"
on public.entities for insert
with check (
  auth.uid() = user_id
  and exists (
    select 1
    from public.stories s
    where s.id = story_id
      and s.user_id = auth.uid()
  )
);

drop policy if exists "entities_owner_update" on public.entities;
create policy "entities_owner_update"
on public.entities for update
using (
  auth.uid() = user_id
  and exists (
    select 1
    from public.stories s
    where s.id = story_id
      and s.user_id = auth.uid()
  )
)
with check (
  auth.uid() = user_id
  and exists (
    select 1
    from public.stories s
    where s.id = story_id
      and s.user_id = auth.uid()
  )
);

drop policy if exists "entities_owner_delete" on public.entities;
create policy "entities_owner_delete"
on public.entities for delete
using (
  auth.uid() = user_id
  and exists (
    select 1
    from public.stories s
    where s.id = story_id
      and s.user_id = auth.uid()
  )
);

-- Entity edges policies: access is scoped through both endpoints' story ownership.
drop policy if exists "entity_edges_owner_select" on public.entity_edges;
create policy "entity_edges_owner_select"
on public.entity_edges for select
using (
  exists (
    select 1
    from public.entities e
    join public.stories s on s.id = e.story_id
    where e.id = source_id
      and s.user_id = auth.uid()
  )
);

drop policy if exists "entity_edges_owner_insert" on public.entity_edges;
create policy "entity_edges_owner_insert"
on public.entity_edges for insert
with check (
  exists (
    select 1
    from public.entities e
    join public.stories s on s.id = e.story_id
    where e.id = source_id
      and s.user_id = auth.uid()
  )
  and exists (
    select 1
    from public.entities e
    join public.stories s on s.id = e.story_id
    where e.id = target_id
      and s.user_id = auth.uid()
  )
);

drop policy if exists "entity_edges_owner_update" on public.entity_edges;
create policy "entity_edges_owner_update"
on public.entity_edges for update
using (
  exists (
    select 1
    from public.entities e
    join public.stories s on s.id = e.story_id
    where e.id = source_id
      and s.user_id = auth.uid()
  )
  and exists (
    select 1
    from public.entities e
    join public.stories s on s.id = e.story_id
    where e.id = target_id
      and s.user_id = auth.uid()
  )
)
with check (
  exists (
    select 1
    from public.entities e
    join public.stories s on s.id = e.story_id
    where e.id = source_id
      and s.user_id = auth.uid()
  )
  and exists (
    select 1
    from public.entities e
    join public.stories s on s.id = e.story_id
    where e.id = target_id
      and s.user_id = auth.uid()
  )
);

drop policy if exists "entity_edges_owner_delete" on public.entity_edges;
create policy "entity_edges_owner_delete"
on public.entity_edges for delete
using (
  exists (
    select 1
    from public.entities e
    join public.stories s on s.id = e.story_id
    where e.id = source_id
      and s.user_id = auth.uid()
  )
  and exists (
    select 1
    from public.entities e
    join public.stories s on s.id = e.story_id
    where e.id = target_id
      and s.user_id = auth.uid()
  )
);
