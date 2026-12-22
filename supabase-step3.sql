-- =====================================================================
-- Challenge - Tournament Management : Supabase setup, step 3
-- Everyone with an account can create and manage their OWN tournaments,
-- share a public link, and receive player registrations.
-- Run in: SQL Editor > New query > paste > Run.  (Run step 1 and 2 first.)
-- Safe to run more than once.
-- =====================================================================

-- 1) Tournaments get a payment note, shown to players after they register.
alter table public.tournaments add column if not exists payment_info text;

-- 2) Who can do what with tournaments
--    * everyone (even logged out) can view PUBLISHED tournaments
--    * the person who created a tournament can always see/edit/delete their own (even drafts)
--    * organizers (you + co-organizers) can manage every tournament
drop policy if exists "anyone can view published tournaments" on public.tournaments;
create policy "anyone can view published tournaments"
  on public.tournaments for select to anon, authenticated
  using (published or created_by = (select auth.uid()) or public.is_organizer());

drop policy if exists "organizers can add tournaments" on public.tournaments;
drop policy if exists "members can add their own tournaments" on public.tournaments;
create policy "members can add their own tournaments"
  on public.tournaments for insert to authenticated
  with check (created_by = (select auth.uid()) or public.is_organizer());

drop policy if exists "organizers can edit tournaments" on public.tournaments;
drop policy if exists "owners can edit their tournaments" on public.tournaments;
create policy "owners can edit their tournaments"
  on public.tournaments for update to authenticated
  using (created_by = (select auth.uid()) or public.is_organizer())
  with check (created_by = (select auth.uid()) or public.is_organizer());

drop policy if exists "organizers can delete tournaments" on public.tournaments;
drop policy if exists "owners can delete their tournaments" on public.tournaments;
create policy "owners can delete their tournaments"
  on public.tournaments for delete to authenticated
  using (created_by = (select auth.uid()) or public.is_organizer());

-- Stop one account from creating hundreds of tournaments (spam guard): 25 each.
create or replace function public.limit_tournaments_per_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_by is not null
     and (select count(*) from public.tournaments where created_by = new.created_by) >= 25
     and not public.is_organizer() then
    raise exception 'You have reached the limit of 25 tournaments.';
  end if;
  return new;
end;
$$;
drop trigger if exists tournaments_limit on public.tournaments;
create trigger tournaments_limit
  before insert on public.tournaments
  for each row execute function public.limit_tournaments_per_user();


-- 3) Registrations: players sign up for a tournament (no account needed)
create table if not exists public.registrations (
  id            uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments (id) on delete cascade,
  name          text not null check (char_length(name) between 2 and 100),
  email         text not null check (char_length(email) between 5 and 200),
  phone         text check (char_length(phone) <= 40),
  level         text check (char_length(level) <= 30),
  status        text not null default 'pending' check (status in ('pending', 'approved', 'declined')),
  created_at    timestamptz not null default now()
);
-- the same email can only register once per tournament
create unique index if not exists registrations_one_per_email
  on public.registrations (tournament_id, lower(email));
create index if not exists registrations_by_tournament on public.registrations (tournament_id);

alter table public.registrations enable row level security;

-- anyone can register for a published tournament that is open (always starts as "pending")
drop policy if exists "anyone can register" on public.registrations;
create policy "anyone can register"
  on public.registrations for insert to anon, authenticated
  with check (
    status = 'pending'
    and exists (
      select 1 from public.tournaments t
      where t.id = tournament_id and t.published and t.status = 'open'
    )
  );

-- only the tournament's owner (or an organizer) can see and manage registrations
drop policy if exists "owners see registrations" on public.registrations;
create policy "owners see registrations"
  on public.registrations for select to authenticated
  using (exists (select 1 from public.tournaments t
                 where t.id = tournament_id
                   and (t.created_by = (select auth.uid()) or public.is_organizer())));

drop policy if exists "owners update registrations" on public.registrations;
create policy "owners update registrations"
  on public.registrations for update to authenticated
  using (exists (select 1 from public.tournaments t
                 where t.id = tournament_id
                   and (t.created_by = (select auth.uid()) or public.is_organizer())))
  with check (exists (select 1 from public.tournaments t
                 where t.id = tournament_id
                   and (t.created_by = (select auth.uid()) or public.is_organizer())));

drop policy if exists "owners delete registrations" on public.registrations;
create policy "owners delete registrations"
  on public.registrations for delete to authenticated
  using (exists (select 1 from public.tournaments t
                 where t.id = tournament_id
                   and (t.created_by = (select auth.uid()) or public.is_organizer())));


-- 4) Public slot counter: shows "5/24 slots" without exposing anyone's details
create or replace function public.slot_counts(t uuid)
returns table (level text, n bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select r.level, count(*)::bigint
  from public.registrations r
  join public.tournaments x on x.id = r.tournament_id
  where r.tournament_id = t and r.status = 'approved' and x.published
  group by r.level;
$$;
grant execute on function public.slot_counts(uuid) to anon, authenticated;
