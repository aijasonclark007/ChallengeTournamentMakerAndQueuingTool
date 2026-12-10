-- =====================================================================
-- Challenge - Match Day : Supabase setup, step 28  (payment QR code on a registration page)
-- Run after step 27. Safe to run more than once.
-- =====================================================================
alter table public.reg_events add column if not exists pay_qr text;
