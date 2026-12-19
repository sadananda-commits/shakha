-- 008_super_admin.sql  -  Super Admin role, disabled accounts, password reset links (run once in the Supabase SQL Editor)

-- 1. Accounts can be forced to choose a new password at next sign-in.
alter table users add column if not exists must_change_password boolean not null default false;

-- 2. Single-use password reset links. Only a hash of the link token is stored.
create table if not exists password_resets (
  id         uuid primary key default gen_random_uuid(),
  user_id    text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_resets_user_idx on password_resets (user_id, created_at desc);
alter table password_resets enable row level security;

-- 3. Allow the new role 'Super Admin' and the new status 'Disabled' whether users.role / users.account_status
--    are plain text with a CHECK constraint, or enum types.
do $$
declare c record; t text;
begin
  -- drop old CHECK constraints that mention role or account_status
  for c in
    select conname from pg_constraint
    where conrelid = 'users'::regclass and contype = 'c'
      and (pg_get_constraintdef(oid) ilike '%role%' or pg_get_constraintdef(oid) ilike '%account_status%')
  loop
    execute format('alter table users drop constraint %I', c.conname);
  end loop;

  -- enum columns: add the new values
  select udt_name into t from information_schema.columns
    where table_name = 'users' and column_name = 'role' and data_type = 'USER-DEFINED';
  if t is not null then execute format('alter type %I add value if not exists %L', t, 'Super Admin'); end if;

  select udt_name into t from information_schema.columns
    where table_name = 'users' and column_name = 'account_status' and data_type = 'USER-DEFINED';
  if t is not null then execute format('alter type %I add value if not exists %L', t, 'Disabled'); end if;

  -- text columns: put back a CHECK that includes the new values (existing rows are not re-validated)
  if exists (select 1 from information_schema.columns where table_name = 'users' and column_name = 'role' and data_type <> 'USER-DEFINED') then
    alter table users add constraint users_role_check
      check (role in ('Participant','Shakha Coordinator','Admin','Super Admin')) not valid;
  end if;
  if exists (select 1 from information_schema.columns where table_name = 'users' and column_name = 'account_status' and data_type <> 'USER-DEFINED') then
    alter table users add constraint users_account_status_check
      check (account_status in ('Pending','Active','Rejected','Inactive','Disabled')) not valid;
  end if;
end $$;
