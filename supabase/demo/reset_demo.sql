-- デモ用アカウント(demo@example.com)のサンプルデータを入れ直す(スケジュールアプリの分)
--
-- 復習アプリ(study-scheduler)と同じ Supabase プロジェクト・同じアカウントを使う。
-- 復習アプリ側の supabase/demo/reset_demo.sql を先に実行しておくこと
-- (アカウントの作り方と、復習のサンプルデータはそちらにある)。
--
-- 使い方: SQL Editor で全文を貼り付けて Run。関数を作ってすぐ1回データを入れ、
-- 毎朝4時5分(日本時間)に入れ直す予約をする。何度実行しても同じ結果になる。
-- 消えるのはデモ用アカウントのデータだけ。
--
-- 日付はすべて「実行した日(日本時間)から何日後か」で書いているので、
-- いつ入れ直しても同じ並びになる。

create extension if not exists pg_cron;
create extension if not exists pgcrypto with schema extensions;

-- API から呼べないよう、公開していないスキーマに置く
create schema if not exists demo;
revoke all on schema demo from public, anon, authenticated;

create or replace function demo.reset_schedule_demo() returns void
language plpgsql security definer
set search_path = public, extensions
as $$
declare
  uid   uuid;
  today date := (now() at time zone 'Asia/Tokyo')::date;
  tue   date;   -- ゼミ(毎週火曜)の初回
  t_id  uuid;
begin
  select id into uid from auth.users where email = 'demo@example.com';
  if uid is null then
    raise exception 'デモ用アカウント demo@example.com がありません。Authentication > Users で作ってください';
  end if;

  update auth.users
     set encrypted_password = crypt('demo-study-2026', gen_salt('bf'))
   where id = uid;

  delete from tasks where user_id = uid;          -- routine_logs は on delete cascade で消える
  delete from events where user_id = uid;
  delete from user_settings where user_id = uid;  -- 色や月表示の設定も既定に戻す

  -- 今日のタスク(1件は昨日からの繰り越し、1件は今日終えたもの)
  insert into tasks (user_id, kind, title, memo, do_date, done, done_at) values
    (uid, 'today', 'ゼミ資料を印刷',           '10部', today,     false, null),
    (uid, 'today', 'メール返信',               null,   today,     false, null),
    (uid, 'today', 'レポートの参考文献を探す', null,   today - 1, false, null),
    (uid, 'today', '研究室の掃除当番',         null,   today,     true,  now()),
    (uid, 'today', 'ESの見直し',               null,   today + 1, false, null),
    (uid, 'today', '面接の練習',               '自己PRを1分で', today + 2, false, null),
    -- 過去の日に終えたもの(週の表示が空にならないように)
    (uid, 'today', '図書館で本を返す',         null,   today - 1, true,  now() - interval '1 day'),
    (uid, 'today', 'バイトのシフト提出',       null,   today - 2, true,  now() - interval '2 days'),
    (uid, 'today', 'ゼミの発表練習',           null,   today - 3, true,  now() - interval '3 days'),
    (uid, 'today', '履歴書の写真を撮る',       null,   today - 4, true,  now() - interval '4 days'),
    (uid, 'today', '健康診断の予約',           null,   today - 5, true,  now() - interval '5 days');

  -- 締め切り(期限切れは出さない)
  insert into tasks (user_id, kind, title, memo, due_date, due_time) values
    (uid, 'deadline', '奨学金の書類',         null,             today + 1,  null),
    (uid, 'deadline', '中間レポート提出',     null,             today + 3,  '23:59'),
    (uid, 'deadline', 'サークル会費',         null,             today + 5,  null),
    (uid, 'deadline', '卒論中間発表スライド', '指導教員に事前確認', today + 10, '12:00');

  -- いつかやる
  insert into tasks (user_id, kind, title, memo) values
    (uid, 'someday', '本棚を整理する',           null),
    (uid, 'someday', 'TOEICの申し込みを調べる', '次の試験日'),
    (uid, 'someday', '友達に誕生日プレゼント',   null);

  -- 定期タスク(過去1週間の完了記録つき。今日の分は未完了)
  insert into tasks (user_id, kind, title, weekdays)
  values (uid, 'routine', '英単語30個', array[0,1,2,3,4,5,6]::smallint[])
  returning id into t_id;
  insert into routine_logs (task_id, user_id, done_on)
  select t_id, uid, today - g from generate_series(1, 7) g where g <> 4;

  insert into tasks (user_id, kind, title, weekdays)
  values (uid, 'routine', 'ジムに行く', array[1,3,5]::smallint[])
  returning id into t_id;
  insert into routine_logs (task_id, user_id, done_on)
  select t_id, uid, d from generate_series(today - 7, today - 1, interval '1 day') d
   where extract(dow from d) in (1, 3, 5);

  -- 予定
  tue := today - ((extract(dow from today)::int - 2 + 7) % 7) - 14;
  insert into events (user_id, title, memo, all_day, start_date, end_date, start_at, end_at, repeat, repeat_weekdays) values
    (uid, 'ゼミ', '3号館 302', false, null, null,
       (tue + time '13:00') at time zone 'Asia/Tokyo', (tue + time '14:30') at time zone 'Asia/Tokyo',
       'weekly', array[2]::smallint[]),
    (uid, '企業説明会(オンライン)', null, false, null, null,
       (today + time '15:00') at time zone 'Asia/Tokyo', (today + time '16:00') at time zone 'Asia/Tokyo',
       'none', '{}'),
    (uid, 'バイト', null, false, null, null,
       (today + 1 + time '18:00') at time zone 'Asia/Tokyo', (today + 1 + time '22:00') at time zone 'Asia/Tokyo',
       'none', '{}'),
    (uid, '歯医者', null, false, null, null,
       (today + 4 + time '10:00') at time zone 'Asia/Tokyo', (today + 4 + time '10:30') at time zone 'Asia/Tokyo',
       'none', '{}'),
    (uid, 'バイト', null, false, null, null,
       (today - 2 + time '18:00') at time zone 'Asia/Tokyo', (today - 2 + time '22:00') at time zone 'Asia/Tokyo',
       'none', '{}'),
    (uid, 'OB訪問', '駅前のカフェ', false, null, null,
       (today - 4 + time '17:00') at time zone 'Asia/Tokyo', (today - 4 + time '18:00') at time zone 'Asia/Tokyo',
       'none', '{}'),
    (uid, '研究室の合宿', null, true, today + 7, today + 9, null, null, 'none', '{}');
end;
$$;

revoke all on function demo.reset_schedule_demo() from public, anon, authenticated;

-- 毎朝4時5分(日本時間)= 19時5分(UTC)に入れ直す
select cron.schedule('reset-schedule-demo', '5 19 * * *', 'select demo.reset_schedule_demo()');

-- いますぐ1回入れる
select demo.reset_schedule_demo();
