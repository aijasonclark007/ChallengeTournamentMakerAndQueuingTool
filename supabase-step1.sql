-- =====================================================================
-- Racketeers B.C. : Supabase setup, step 1 (organizers + tournaments)
-- How to run: Supabase > SQL Editor > New query > paste PART 1 > Run.
-- Then do PART 2 (it needs your login to exist first).
-- Safe to run twice: it will not duplicate anything.
-- =====================================================================
-- ---------------------------------------------------------------------
-- PART 1 : tables and security rules
-- ---------------------------------------------------------------------
-- 1) Organizers: the only people who may create or edit anything.
create table if not exists public.organizers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text,
  role text not null default 'organizer' check (role in ('owner', 'organizer')),
  created_at timestamptz not null default now()
);

alter table public.organizers enable row level security;

-- Small helper used by every rule below: "is the logged-in person an organizer?"
create or replace function public.is_organizer () returns boolean language sql stable security definer
set
  search_path = public as $$
  select exists (select 1 from public.organizers where user_id = auth.uid());
$$;

drop policy if exists "organizers can see organizers" on public.organizers;

create policy "organizers can see organizers" on public.organizers for
select
  to authenticated using (public.is_organizer ());

-- 2) Tournaments: everyone can VIEW them, only organizers can change them.
create table if not exists public.tournaments (
  id uuid primary key default gen_random_uuid (),
  slug text not null unique, -- the page address, e.g. nov-8
  name text not null, -- card name, e.g. Nov 8 Tournament
  title text, -- headline on the event page
  event_date date,
  time_text text,
  venue text,
  status text not null default 'soon' check (status in ('soon', 'open', 'done')),
  category text,
  fee text,
  deadline text,
  perks text,
  levels jsonb not null default '{}'::jsonb, -- {"High":{"cap":24,"base":"A / B"}, ...}
  rules jsonb not null default '[]'::jsonb, -- [["emoji","title","text"], ...]
  cover_url text,
  endpoint text, -- current Google Sheet registration link (until we move it)
  published boolean not null default true, -- untick to hide a draft from the public
  created_by uuid references auth.users (id) default auth.uid (),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.tournaments enable row level security;

drop policy if exists "anyone can view published tournaments" on public.tournaments;

create policy "anyone can view published tournaments" on public.tournaments for
select
  to anon,
  authenticated using (
    published
    or public.is_organizer ()
  );

drop policy if exists "organizers can add tournaments" on public.tournaments;

create policy "organizers can add tournaments" on public.tournaments for insert to authenticated
with
  check (public.is_organizer ());

drop policy if exists "organizers can edit tournaments" on public.tournaments;

create policy "organizers can edit tournaments" on public.tournaments
for update
  to authenticated using (public.is_organizer ())
with
  check (public.is_organizer ());

drop policy if exists "organizers can delete tournaments" on public.tournaments;

create policy "organizers can delete tournaments" on public.tournaments for delete to authenticated using (public.is_organizer ());

-- Keep "updated_at" fresh whenever a tournament is edited.
create or replace function public.touch_updated_at () returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists tournaments_touch on public.tournaments;

create trigger tournaments_touch before
update on public.tournaments for each row
execute function public.touch_updated_at ();

-- 3) (The original setup added a sample tournament here. It was removed so a fresh database starts empty.
--     Create tournaments from the app instead.)

-- ---------------------------------------------------------------------
-- PART 2 : make yourself the owner (run AFTER you create your login)
-- Authentication > Users > Add user > Create new user (tick "Auto Confirm User").
-- Then replace the email below with that same email and run it.
-- ---------------------------------------------------------------------
-- insert into public.organizers (user_id, email, role)
-- select id, email, 'owner' from auth.users where email = 'PUT-YOUR-EMAIL-HERE'
-- on conflict (user_id) do nothing;
-- To add a co-organizer later: create their user the same way, then run:
-- insert into public.organizers (user_id, email, role)
-- select id, email, 'organizer' from auth.users where email = 'THEIR-EMAIL-HERE'
-- on conflict (user_id) do nothing;
-- To remove a co-organizer:
-- delete from public.organizers where email = 'THEIR-EMAIL-HERE';
-- ---------------------------------------------------------------------
-- OPTIONAL CHECK : prove that strangers cannot change anything
-- Run these two blocks one at a time. Block A should list Nov 8.
-- Block B should FAIL with "row-level security" (that is the good result).
-- ---------------------------------------------------------------------
-- A)  begin; set local role anon; select slug, name from public.tournaments; rollback;
-- B)  begin; set local role anon; insert into public.tournaments (slug, name) values ('hacker', 'x'); rollback;