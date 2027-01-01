-- 함께 열기 최소 백엔드. 위치 좌표 컬럼 없음(Zero Location Leak).
create extension if not exists pgcrypto;
create table if not exists public.rooms(
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  total_tiles int not null default 100,
  per_tile_m int not null default 1000,
  cover_url text,
  created_at timestamptz not null default now()
);
create table if not exists public.contributions(
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  anon_id text not null,
  nickname text not null default '익명',
  distance_m int not null check(distance_m>0 and distance_m<=100000),
  created_at timestamptz not null default now()
);
alter table public.rooms enable row level security;
alter table public.contributions enable row level security;
drop policy if exists rooms_read on public.rooms;
create policy rooms_read on public.rooms for select using(true);
drop policy if exists rooms_insert on public.rooms;
create policy rooms_insert on public.rooms for insert with check(true);
drop policy if exists contrib_read on public.contributions;
create policy contrib_read on public.contributions for select using(true);
drop policy if exists contrib_insert on public.contributions;
create policy contrib_insert on public.contributions for insert with check(true);
insert into storage.buckets(id,name,public) values('partner-puzzle-covers','partner-puzzle-covers',true)
on conflict(id) do update set public=true;
drop policy if exists covers_read on storage.objects;
create policy covers_read on storage.objects for select using(bucket_id='partner-puzzle-covers');
drop policy if exists covers_insert on storage.objects;
create policy covers_insert on storage.objects for insert with check(bucket_id='partner-puzzle-covers');
