create table if not exists public.guesses(
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms(id) on delete cascade,
  anon_id text not null,
  nickname text not null default '익명',
  guess text not null check(char_length(guess)<=100),
  created_at timestamptz not null default now(),
  unique(room_id, anon_id)
);
alter table public.guesses enable row level security;
drop policy if exists guesses_read on public.guesses;
create policy guesses_read on public.guesses for select using(true);
drop policy if exists guesses_insert on public.guesses;
create policy guesses_insert on public.guesses for insert with check(true);
drop policy if exists guesses_update on public.guesses;
create policy guesses_update on public.guesses for update using(true);
grant select,insert,update on public.guesses to anon,authenticated;
alter table public.rooms add column if not exists answer text;
notify pgrst,'reload schema';
