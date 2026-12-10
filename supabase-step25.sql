-- =====================================================================
-- Challenge - Match Day : Supabase setup, step 25  (online registration with ID check)
-- Players register on register.html, upload a valid ID, and an AI reads the name off it.
-- You review and approve on registrations.html. ID photos are private and deleted after the event.
-- Run in: SQL Editor > New query > paste > Run. Safe to run more than once.
-- Players never touch these tables directly: the server function "register" saves their entry.
-- =====================================================================

-- 1) Your registration pages (one per tournament)
create table if not exists public.reg_events (
  id               uuid primary key default gen_random_uuid(),
  owner            uuid not null default auth.uid() references auth.users (id) on delete cascade,
  slug             text not null unique check (slug ~ '^[a-z0-9-]{3,40}$'),   -- the page address: register.html?e=<slug>
  name             text not null check (char_length(name) between 2 and 120),
  event_date       date,
  categories       text[] not null default '{}',                              -- e.g. {"Men's Doubles High","Mixed Doubles Mid"}
  fee_note         text not null default '',                                  -- shown on the form, e.g. "PHP 500 per player"
  payment_info     text not null default '',                                  -- how to pay (GCash number etc.), shown after registering
  instructions     text not null default '',
  open             boolean not null default true,
  max_entries      int check (max_entries is null or max_entries > 0),
  notify_email     text not null default '',                                  -- you get an email here when someone registers (optional)
  next_no          int not null default 1,                                    -- the next entry number to hand out
  delete_ids_after date,                                                      -- ID photos are deleted after this day
  created_at       timestamptz not null default now()
);
alter table public.reg_events enable row level security;
drop policy if exists "reg_events mine" on public.reg_events;
create policy "reg_events mine" on public.reg_events for all to authenticated
  using (owner = (select auth.uid())) with check (owner = (select auth.uid()));

-- 2) Entries
create table if not exists public.reg_entries (
  id             uuid primary key default gen_random_uuid(),
  event_id       uuid not null references public.reg_events (id) on delete cascade,
  entry_no       int not null,                                                -- entry number the player searches with: 1, 2, 3...
  typed_name     text not null,                                               -- what the player typed
  display_name   text not null default '',                                    -- how they like to be shown
  official_name  text not null,                                               -- the name that goes in the draw (from the ID when it was readable)
  id_name        text not null default '',                                    -- exactly what the ID said
  id_type        text not null default '',
  id_hash        text,                                                        -- one-way scrambled ID number, used only to catch duplicates
  name_dob_hash  text,                                                        -- one-way scrambled name + birthdate
  dob            date,
  id_expiry      date,
  email          text not null,
  phone          text not null default '',
  categories     text[] not null default '{}',
  status         text not null default 'pending' check (status in ('pending','needs_review','approved','rejected')),
  flags          text[] not null default '{}',                                -- name_differs, duplicate_id, unreadable, expired, not_gov_id, reupload
  duplicate_of   uuid,
  ocr_model      text not null default '',
  ocr_confidence numeric,
  id_path        text,                                                        -- private file path, emptied when the photo is deleted
  pay_path       text,
  pay_status     text not null default 'unpaid' check (pay_status in ('unpaid','submitted','confirmed','rejected')),
  pay_amount     numeric,                                                     -- what the player says they paid
  pay_ref        text not null default '',                                    -- GCash / bank reference number from the player
  paid_at        timestamptz,
  pay_reject_reason text not null default '',
  reject_reason  text not null default '',
  note           text not null default '',
  consent_at     timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  reviewed_at    timestamptz,
  ids_deleted_at timestamptz
);
create index if not exists reg_entries_event_idx on public.reg_entries (event_id, created_at);
create index if not exists reg_entries_idhash_idx on public.reg_entries (event_id, id_hash) where id_hash is not null;
create unique index if not exists reg_entries_no_idx on public.reg_entries (event_id, entry_no);
alter table public.reg_entries enable row level security;

drop policy if exists "reg_entries see mine" on public.reg_entries;
create policy "reg_entries see mine" on public.reg_entries for select to authenticated
  using (exists (select 1 from public.reg_events e where e.id = event_id and e.owner = (select auth.uid())));
drop policy if exists "reg_entries edit mine" on public.reg_entries;
create policy "reg_entries edit mine" on public.reg_entries for update to authenticated
  using (exists (select 1 from public.reg_events e where e.id = event_id and e.owner = (select auth.uid())))
  with check (exists (select 1 from public.reg_events e where e.id = event_id and e.owner = (select auth.uid())));
drop policy if exists "reg_entries delete mine" on public.reg_entries;
create policy "reg_entries delete mine" on public.reg_entries for delete to authenticated
  using (exists (select 1 from public.reg_events e where e.id = event_id and e.owner = (select auth.uid())));
-- (no insert policy on purpose: only the server function can add an entry)

-- Hands out entry numbers one at a time, even when two people register at the same moment.
create or replace function public.reg_next_no(p_event uuid) returns int
language sql security definer set search_path = '' as $$
  update public.reg_events set next_no = next_no + 1 where id = p_event returning next_no - 1;
$$;
revoke all on function public.reg_next_no(uuid) from public, anon, authenticated;
grant execute on function public.reg_next_no(uuid) to service_role;

-- 3) Private storage for ID photos and payment proof. Nothing here is public.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('reg-files', 'reg-files', false, 8388608, array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = 8388608, allowed_mime_types = array['image/jpeg','image/png','image/webp'];

-- files are stored as  <event id>/<entry id>/id.jpg  and  .../pay.jpg ; only that event's owner can open or delete them
drop policy if exists "reg-files owner read" on storage.objects;
create policy "reg-files owner read" on storage.objects for select to authenticated
  using (bucket_id = 'reg-files' and exists (select 1 from public.reg_events e
         where e.id::text = (storage.foldername(name))[1] and e.owner = (select auth.uid())));
drop policy if exists "reg-files owner delete" on storage.objects;
create policy "reg-files owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'reg-files' and exists (select 1 from public.reg_events e
         where e.id::text = (storage.foldername(name))[1] and e.owner = (select auth.uid())));

-- Done. Next: deploy the two server functions and add their secrets (see REGISTRATION-SETUP.md).
