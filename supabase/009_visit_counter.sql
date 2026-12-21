create table if not exists site_counter (id int primary key, visits bigint not null default 0);
alter table site_counter enable row level security;
insert into site_counter (id) values (1) on conflict do nothing;
create or replace function hit_counter() returns bigint language sql as
$$ update site_counter set visits = visits + 1 where id = 1 returning visits $$;
revoke execute on function hit_counter() from public, anon, authenticated;
grant execute on function hit_counter() to service_role;
notify pgrst, 'reload schema';
