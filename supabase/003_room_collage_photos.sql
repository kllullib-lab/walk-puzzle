create table if not exists public.room_photos(
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  user_id text not null,
  nickname text not null default '익명',
  image_url text not null,
  created_at timestamptz not null default now(),
  unique(room_id,user_id)
);
alter table public.room_photos enable row level security;
drop policy if exists rp_read on public.room_photos;
create policy rp_read on public.room_photos for select using(true);
drop policy if exists rp_insert on public.room_photos;
create policy rp_insert on public.room_photos for insert with check(true);
drop policy if exists rp_update on public.room_photos;
create policy rp_update on public.room_photos for update using(true);
grant select,insert,update on public.room_photos to anon,authenticated;
insert into storage.buckets(id,name,public) values('room-collage-sources','room-collage-sources',true)
on conflict(id) do update set public=true;
drop policy if exists rcs_read on storage.objects;
create policy rcs_read on storage.objects for select using(bucket_id='room-collage-sources');
drop policy if exists rcs_insert on storage.objects;
create policy rcs_insert on storage.objects for insert with check(bucket_id='room-collage-sources');
drop policy if exists rcs_update on storage.objects;
create policy rcs_update on storage.objects for update using(bucket_id='room-collage-sources');
notify pgrst,'reload schema';
