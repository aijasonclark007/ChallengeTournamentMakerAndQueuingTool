-- Step 31: usage warnings (emails left today, database size, photo storage).
-- Safe to run twice. Run it in the Supabase SQL Editor, then re-run the GitHub Action "Deploy registration functions".
-- usage_alerts remembers which warning emails were already sent to the admin today, so each level is mailed once a day.
create table if not exists public.usage_alerts (
  day date not null,
  kind text not null,
  created_at timestamptz not null default now(),
  primary key (day, kind)
);
alter table public.usage_alerts enable row level security;     -- no policies: only the server functions (service role) can read or write it

-- total size of the database and of the stored photos, for the usage box. Only the server functions may call it.
create or replace function public.app_usage() returns json
language sql security definer set search_path = public, storage as $$
  select json_build_object(
    'db_bytes', pg_database_size(current_database()),
    'storage_bytes', coalesce((select sum((metadata->>'size')::bigint) from storage.objects), 0));
$$;
revoke all on function public.app_usage() from public, anon, authenticated;
grant execute on function public.app_usage() to service_role;
