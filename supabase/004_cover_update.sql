revoke update on public.rooms from anon, authenticated;
grant update(cover_url) on public.rooms to anon, authenticated;
drop policy if exists rooms_update on public.rooms;
create policy rooms_update on public.rooms for update using(true);
drop policy if exists covers_update on storage.objects;
create policy covers_update on storage.objects for update
  using(bucket_id='partner-puzzle-covers');
notify pgrst,'reload schema';
