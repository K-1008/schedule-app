-- 月表示に出す区分をアカウントに保存する
-- 選べるのは 予定(event)・締め切り(deadline)・今日のタスク(today)・定期タスク(routine)。
-- 初期値は今までと同じ「予定と締め切り」。
-- user_settings の既存のRLSポリシー（自分の行だけ）がそのまま効く。

alter table public.user_settings
  add column if not exists month_categories text[] not null
  default array['event', 'deadline']::text[];

alter table public.user_settings drop constraint if exists user_settings_month_categories_check;
alter table public.user_settings
  add constraint user_settings_month_categories_check
  check (month_categories <@ array['event', 'deadline', 'today', 'routine']::text[]);
