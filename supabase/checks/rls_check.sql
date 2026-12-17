-- RLS（行レベルの権限）の確認用SQL。SQL Editor に全部貼って1回実行する。
-- 「未ログインの人」と「別のユーザー」になりきって読み書きを試し、結果を表で出す。
-- 書き込みの試しはすべて取り消すので、データは変わらない。ok がすべて true なら合格。

create temp table if not exists rls_result (no serial, check_name text, result text, ok boolean);
truncate rls_result;
grant insert, select on rls_result to anon, authenticated;
grant usage on sequence rls_result_no_seq to anon, authenticated;

-- 1. public の全テーブルで RLS が有効か
insert into rls_result (check_name, result, ok)
select 'RLSが有効: ' || c.relname,
       case when c.relrowsecurity then '有効' else '無効' end,
       c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r';

-- なりすましの相手（実在する最初のユーザー）。いなければ適当なID
select set_config('rls.victim',
  coalesce((select id::text from auth.users order by created_at limit 1), gen_random_uuid()::text), false);

-- 書き込みを試して、何件できたかを記録する（試した変更は必ず取り消す）
create or replace function pg_temp.try_write(label text, stmt text) returns void language plpgsql as $$
declare n bigint;
begin
  begin
    execute stmt;
    get diagnostics n = row_count;
    raise exception 'rls_rows:%', n;  -- ここで変更を取り消す
  exception when others then
    if sqlerrm like 'rls_rows:%' then
      n := substr(sqlerrm, 10)::bigint;
      insert into rls_result (check_name, result, ok) values (label, n || '件できた', n = 0);
    else
      insert into rls_result (check_name, result, ok) values (label, '拒否: ' || sqlerrm, true);
    end if;
  end;
end $$;
grant execute on function pg_temp.try_write(text, text) to anon, authenticated;

-- 読み取りを試して、何件見えたかを記録する（権限がなく読めないのも合格）
create or replace function pg_temp.try_read(label text, tbl text) returns void language plpgsql as $$
declare n bigint;
begin
  execute format('select count(*) from public.%I', tbl) into n;
  insert into rls_result (check_name, result, ok) values (label, n || '件見えた', n = 0);
exception when insufficient_privilege then
  insert into rls_result (check_name, result, ok) values (label, '拒否: ' || sqlerrm, true);
end $$;
grant execute on function pg_temp.try_read(text, text) to anon, authenticated;

create or replace function pg_temp.run_as(who text) returns void language plpgsql as $$
declare
  t text;
  v text := current_setting('rls.victim');
begin
  foreach t in array array['tasks', 'routine_logs', 'events', 'user_settings'] loop
    perform pg_temp.try_read(who || ': ' || t || ' を読む', t);
    perform pg_temp.try_write(who || ': ' || t || ' を書き換える', format('update public.%I set user_id = user_id', t));
    perform pg_temp.try_write(who || ': ' || t || ' を消す', format('delete from public.%I', t));
  end loop;
  perform pg_temp.try_write(who || ': 他人として tasks に追加',
    format('insert into public.tasks (user_id, title, kind, do_date) values (%L, ''rls-check'', ''today'', current_date)', v));
  perform pg_temp.try_write(who || ': 他人として events に追加',
    format('insert into public.events (user_id, title, all_day, start_date, end_date) values (%L, ''rls-check'', true, current_date, current_date)', v));
  perform pg_temp.try_write(who || ': 他人として user_settings に追加',
    format('insert into public.user_settings (user_id) values (%L) on conflict (user_id) do update set colors = excluded.colors', v));
end $$;
grant execute on function pg_temp.run_as(text) to anon, authenticated;

-- 2. 未ログイン（anon）
set role anon;
select pg_temp.run_as('未ログイン');
reset role;

-- 3. 別のユーザー（ログインしているが、データの持ち主ではない）
select set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, false);
set role authenticated;
select pg_temp.run_as('別のユーザー');
reset role;
select set_config('request.jwt.claims', '', false);

select check_name as "確認", result as "結果", ok from rls_result order by ok, no;
