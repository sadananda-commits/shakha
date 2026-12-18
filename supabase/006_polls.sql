-- 006_polls.sql  -  Community polls (run once in the Supabase SQL Editor)
-- Access is decided by the Edge Function (polls.ts), like every other table in this portal:
-- RLS is ON with no policies, so the anon key can read and write nothing.

create table if not exists polls (
  id                 uuid primary key default gen_random_uuid(),
  title              text not null check (char_length(title) between 1 and 200),
  description        text check (description is null or char_length(description) <= 1000),
  created_by         text not null,                 -- users.user_id (for example U007)
  created_by_name    text,
  audience           text not null default 'all_members'
                     check (audience in ('all','all_members','coordinators_and_admins','only_coordinators','only_admins')),
  names_visibility   text not null default 'host_only'
                     check (names_visibility in ('all','coordinators_and_admins','only_coordinators','only_admins','host_only')),
  results_visibility text not null default 'all'
                     check (results_visibility in ('all','coordinators_and_admins','only_coordinators','only_admins')),
  is_active          boolean not null default true,
  created_at         timestamptz not null default now(),
  expires_at         timestamptz
);

create table if not exists poll_options (
  id          uuid primary key default gen_random_uuid(),
  poll_id     uuid not null references polls(id) on delete cascade,
  option_text text not null check (char_length(option_text) between 1 and 120),
  sort_order  int  not null default 0
);

create table if not exists poll_votes (
  id         uuid primary key default gen_random_uuid(),
  poll_id    uuid not null references polls(id) on delete cascade,
  option_id  uuid not null references poll_options(id) on delete cascade,
  user_id    text,                                   -- null for a guest who voted by name
  guest_key  text,                                   -- random browser key for guests (limits repeat votes)
  voter_name text not null,
  voted_at   timestamptz not null default now(),
  check (user_id is not null or guest_key is not null)
);

-- One vote per signed-in user per poll, and one per guest browser per poll.
create unique index if not exists poll_votes_one_per_user  on poll_votes (poll_id, user_id)   where user_id   is not null;
create unique index if not exists poll_votes_one_per_guest on poll_votes (poll_id, guest_key) where guest_key is not null;

create index if not exists polls_created_idx        on polls (created_at desc);
create index if not exists poll_options_poll_idx    on poll_options (poll_id, sort_order);
create index if not exists poll_votes_poll_idx      on poll_votes (poll_id);
create index if not exists poll_votes_option_idx    on poll_votes (option_id);

alter table polls        enable row level security;
alter table poll_options enable row level security;
alter table poll_votes   enable row level security;
