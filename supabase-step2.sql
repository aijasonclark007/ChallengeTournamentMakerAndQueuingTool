-- =====================================================================
-- Racketeers B.C. : Supabase setup, step 2 (cloud saves + saved players)
-- Run in SQL Editor > New query > paste all > Run. Safe to run twice.
-- Every row belongs to one logged-in user and is private to that user.
-- =====================================================================

-- Keeps "updated_at" fresh (same helper as step 1, repeated so this file works alone).
create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1) Saved Draw & Schedule files (players, teams, brackets, schedule, scores).
--    Named draw_tournaments so it never mixes with the PUBLIC "tournaments" table from step 1.
create table if not exists public.draw_tournaments (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null,
  info       text not null default '',
  state      jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists draw_tournaments_user_idx on public.draw_tournaments (user_id, updated_at desc);
alter table public.draw_tournaments enable row level security;

drop policy if exists "own draws: read" on public.draw_tournaments;
create policy "own draws: read" on public.draw_tournaments for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "own draws: add" on public.draw_tournaments;
create policy "own draws: add" on public.draw_tournaments for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "own draws: edit" on public.draw_tournaments;
create policy "own draws: edit" on public.draw_tournaments for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "own draws: delete" on public.draw_tournaments;
create policy "own draws: delete" on public.draw_tournaments for delete to authenticated
  using ((select auth.uid()) = user_id);

drop trigger if exists draw_tournaments_touch on public.draw_tournaments;
create trigger draw_tournaments_touch
  before update on public.draw_tournaments
  for each row execute function public.touch_updated_at();

-- 2) Saved players, for the queuing tool's player selector.
create table if not exists public.saved_players (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null,
  level      text not null check (level in ('High', 'Mid', 'Low')),
  created_at timestamptz not null default now(),
  unique (user_id, name)
);
alter table public.saved_players enable row level security;

drop policy if exists "own players: read" on public.saved_players;
create policy "own players: read" on public.saved_players for select to authenticated
  using ((select auth.uid()) = user_id);
drop policy if exists "own players: add" on public.saved_players;
create policy "own players: add" on public.saved_players for insert to authenticated
  with check ((select auth.uid()) = user_id);
drop policy if exists "own players: edit" on public.saved_players;
create policy "own players: edit" on public.saved_players for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "own players: delete" on public.saved_players;
create policy "own players: delete" on public.saved_players for delete to authenticated
  using ((select auth.uid()) = user_id);
