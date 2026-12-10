-- =====================================================================
-- Challenge - Match Day : Supabase setup, step 27  (link a registration page to its tournament)
-- Run after step 26. Safe to run more than once.
-- =====================================================================
alter table public.reg_events add column if not exists tournament_id uuid;
create index if not exists reg_events_tournament_idx on public.reg_events (tournament_id);
