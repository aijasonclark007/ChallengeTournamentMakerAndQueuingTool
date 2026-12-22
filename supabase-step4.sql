-- =====================================================================
-- Challenge - Tournament Management : Supabase setup, step 4  (Queuing Tool)
-- Shared queue sessions: several organizers on their own phones, one live queue.
-- Run in: SQL Editor > New query > paste > Run.  (Run steps 1-3 first.)
-- Safe to run more than once.
-- =====================================================================

-- 1) A queue session = one playing night. "state" holds players, courts and matches.
create table if not exists public.queue_sessions (
  id          uuid primary key default gen_random_uuid(),
  owner       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null default 'Session' check (char_length(name) between 1 and 80),
  join_code   text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 6)),   -- co-organizers type this to join
  public_code text not null unique default substr(md5(gen_random_uuid()::text), 1, 12),          -- the read-only live board link
  state       jsonb not null default '{}'::jsonb,
  version     integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.queue_sessions enable row level security;

-- 2) Co-organizers who joined a session with its code
create table if not exists public.queue_members (
  session_id uuid not null references public.queue_sessions (id) on delete cascade,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  joined_at  timestamptz not null default now(),
  primary key (session_id, user_id)
);
alter table public.queue_members enable row level security;

-- helper checks (security definer, so the two tables can refer to each other safely)
create or replace function public.owns_queue(sid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.queue_sessions where id = sid and owner = (select auth.uid()));
$$;
create or replace function public.is_queue_member(sid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.queue_members where session_id = sid and user_id = (select auth.uid()));
$$;

-- 3) Who can do what
drop policy if exists "see my queue sessions" on public.queue_sessions;
create policy "see my queue sessions" on public.queue_sessions for select to authenticated
  using (owner = (select auth.uid()) or public.is_queue_member(id));

drop policy if exists "create queue sessions" on public.queue_sessions;
create policy "create queue sessions" on public.queue_sessions for insert to authenticated
  with check (owner = (select auth.uid()));

drop policy if exists "update queue sessions" on public.queue_sessions;
create policy "update queue sessions" on public.queue_sessions for update to authenticated
  using (owner = (select auth.uid()) or public.is_queue_member(id))
  with check (owner = (select auth.uid()) or public.is_queue_member(id));

drop policy if exists "delete my queue sessions" on public.queue_sessions;
create policy "delete my queue sessions" on public.queue_sessions for delete to authenticated
  using (owner = (select auth.uid()));

drop policy if exists "see queue members" on public.queue_members;
create policy "see queue members" on public.queue_members for select to authenticated
  using (user_id = (select auth.uid()) or public.owns_queue(session_id));

drop policy if exists "leave or remove queue members" on public.queue_members;
create policy "leave or remove queue members" on public.queue_members for delete to authenticated
  using (user_id = (select auth.uid()) or public.owns_queue(session_id));

-- keep updated_at fresh (function created in step 1)
drop trigger if exists queue_sessions_touch on public.queue_sessions;
create trigger queue_sessions_touch before update on public.queue_sessions
  for each row execute function public.touch_updated_at();

-- 4) Join a session with its 6-character code (must be signed in)
create or replace function public.join_queue_session(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare sid uuid;
begin
  if (select auth.uid()) is null then raise exception 'Please sign in first.'; end if;
  select id into sid from public.queue_sessions where join_code = upper(trim(p_code));
  if sid is null then raise exception 'That code was not found.'; end if;
  insert into public.queue_members (session_id, user_id) values (sid, (select auth.uid())) on conflict do nothing;
  return sid;
end;
$$;
revoke all on function public.join_queue_session(text) from public, anon;
grant execute on function public.join_queue_session(text) to authenticated;

-- 5) Public read-only live board (no login). Payments and fees are left out.
create or replace function public.get_public_queue(p_code text)
returns table (name text, state jsonb, updated_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select q.name,
         jsonb_set(q.state - 'fees' - 'seeds', '{players}',
           coalesce((select jsonb_agg(p - 'paid') from jsonb_array_elements(coalesce(q.state -> 'players', '[]'::jsonb)) p), '[]'::jsonb)),
         q.updated_at
  from public.queue_sessions q
  where q.public_code = p_code;
$$;
grant execute on function public.get_public_queue(text) to anon, authenticated;

-- 6) Live updates between phones
do $$
begin
  alter publication supabase_realtime add table public.queue_sessions;
exception when duplicate_object then null;
          when undefined_object then null;
end $$;
