-- Tessera leaderboard schema. Run once in the Supabase SQL editor.
-- All tables are locked (RLS on, no policies). Only the tessera Edge Function,
-- which uses the service role, reads and writes them.

create extension if not exists pgcrypto;

create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  secret_hash text not null,
  name text not null check (char_length(name) between 1 and 16),
  friend_code text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists friends (
  player_id uuid not null references players(id) on delete cascade,
  friend_id uuid not null references players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (player_id, friend_id),
  check (player_id <> friend_id)
);

create table if not exists rounds (
  id bigint generated always as identity primary key,
  player_id uuid not null references players(id) on delete cascade,
  mode text not null check (mode in ('classic','daily')),
  seed integer not null,
  time_limit integer not null,
  day text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'started' check (status in ('started','done','late')),
  score integer,
  words integer,
  word_list text[]
);
create unique index if not exists rounds_one_daily on rounds(player_id, day) where mode = 'daily';
create index if not exists rounds_board on rounds(mode, day, status, score desc);
create index if not exists rounds_player on rounds(player_id, mode, status);

alter table players enable row level security;
alter table friends enable row level security;
alter table rounds enable row level security;
revoke all on players, friends, rounds from anon, authenticated;

create or replace function tessera_lb(kind text, day_key text, ids uuid[])
returns table(player_id uuid, name text, score integer, words integer)
language sql stable as $$
  select p.id, p.name, x.score, x.words
  from (
    select distinct on (r.player_id) r.player_id, r.score, r.words
    from rounds r
    where r.status = 'done'
      and r.mode = case when kind = 'daily' then 'daily' else 'classic' end
      and (kind <> 'daily' or r.day = day_key)
      and (ids is null or r.player_id = any(ids))
    order by r.player_id, r.score desc, r.words desc, r.finished_at asc
  ) x
  join players p on p.id = x.player_id
  order by x.score desc, x.words desc
  limit 50
$$;
revoke execute on function tessera_lb(text, text, uuid[]) from public, anon, authenticated;
