-- 007_poll_shakhas.sql  -  lets a poll be limited to one or more Shakhas (run once in the Supabase SQL Editor)
-- NULL or an empty list = all Shakhas.
alter table polls add column if not exists shakha_ids text[];
