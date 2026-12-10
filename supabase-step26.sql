-- =====================================================================
-- Challenge - Match Day : Supabase setup, step 26  (remember when an email could not be sent)
-- Run after step 25. Safe to run more than once.
-- =====================================================================
alter table public.reg_entries add column if not exists mail_note text not null default '';
