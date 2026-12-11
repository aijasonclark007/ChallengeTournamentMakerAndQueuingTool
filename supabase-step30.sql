-- Re-creates the rules that let the event owner open and delete ID photos. Safe to run more than once.
drop policy if exists "reg-files owner read" on storage.objects;
create policy "reg-files owner read" on storage.objects for select to authenticated
  using (bucket_id = 'reg-files' and exists (select 1 from public.reg_events e
         where e.id::text = (storage.foldername(name))[1] and e.owner = (select auth.uid())));
drop policy if exists "reg-files owner delete" on storage.objects;
create policy "reg-files owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'reg-files' and exists (select 1 from public.reg_events e
         where e.id::text = (storage.foldername(name))[1] and e.owner = (select auth.uid())));
