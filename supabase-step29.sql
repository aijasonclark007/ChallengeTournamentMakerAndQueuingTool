-- =====================================================================
-- Challenge - Match Day : Supabase setup, step 29  (doubles teams + fee per category)
-- Run after step 28. Safe to run more than once.
-- One entry = one team of two players. Player 1 uses the existing columns, Player 2 uses the p2_ columns.
-- =====================================================================
alter table public.reg_events  add column if not exists cat_fees jsonb not null default '{}'::jsonb;   -- {"Men's Doubles A": 600}  fee per team

alter table public.reg_entries add column if not exists fee_due          numeric;
alter table public.reg_entries add column if not exists p2_typed_name    text;
alter table public.reg_entries add column if not exists p2_official_name text;
alter table public.reg_entries add column if not exists p2_id_name       text;
alter table public.reg_entries add column if not exists p2_id_type       text;
alter table public.reg_entries add column if not exists p2_id_hash       text;
alter table public.reg_entries add column if not exists p2_name_dob_hash text;
alter table public.reg_entries add column if not exists p2_dob           date;
alter table public.reg_entries add column if not exists p2_id_expiry     date;
alter table public.reg_entries add column if not exists p2_email         text;
alter table public.reg_entries add column if not exists p2_phone         text;
alter table public.reg_entries add column if not exists p2_ocr_model     text;
alter table public.reg_entries add column if not exists p2_ocr_confidence numeric;
alter table public.reg_entries add column if not exists p2_id_path       text;
alter table public.reg_entries add column if not exists p2_flags         text[] not null default '{}';

create index if not exists reg_entries_p2_idhash_idx on public.reg_entries (event_id, p2_id_hash);
create index if not exists reg_entries_p2_email_idx  on public.reg_entries (event_id, p2_email);
