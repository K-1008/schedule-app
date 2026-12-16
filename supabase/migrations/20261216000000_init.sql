-- フェーズ1: 初期テーブル
-- tasks / routine_logs / events / user_settings
-- 全テーブルでRLSを有効にし、ログインユーザー自身の行だけ読み書きできるようにする。

-- =========================================================
-- tasks: 今日のタスク・定期タスク・締め切り
-- =========================================================
create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  memo        text,
  kind        text not null check (kind in ('today', 'routine', 'deadline')),
  -- 定期タスクの曜日（0=日〜6=土）
  weekdays    smallint[] not null default '{}'
              check (weekdays <@ array[0,1,2,3,4,5,6]::smallint[]),
  -- 今日のタスクの実施日（日本時間の日付）
  do_date     date,
  -- 締め切り日（日本時間の日付）と時刻（null なら終日）
  due_date    date,
  due_time    time,
  done        boolean not null default false,
  done_at     timestamptz,
  created_at  timestamptz not null default now(),
  constraint tasks_today_needs_do_date check (kind <> 'today' or do_date is not null),
  constraint tasks_deadline_needs_due_date check (kind <> 'deadline' or due_date is not null),
  constraint tasks_routine_needs_weekdays check (kind <> 'routine' or cardinality(weekdays) > 0)
);

create index if not exists tasks_user_kind_idx on public.tasks (user_id, kind, done);

-- =========================================================
-- routine_logs: 定期タスクをその日に終えた記録
-- =========================================================
create table if not exists public.routine_logs (
  id          uuid primary key default gen_random_uuid(),
  task_id     uuid not null references public.tasks (id) on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  done_on     date not null,
  created_at  timestamptz not null default now(),
  constraint routine_logs_task_day_unique unique (task_id, done_on)
);

create index if not exists routine_logs_user_day_idx on public.routine_logs (user_id, done_on);

-- =========================================================
-- events: 予定（終日 or 時間指定。複数日にまたがってよい）
-- =========================================================
create table if not exists public.events (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  memo        text,
  all_day     boolean not null default false,
  -- 終日のとき使う（日本時間の日付、end_date は最終日を含む）
  start_date  date,
  end_date    date,
  -- 時間指定のとき使う
  start_at    timestamptz,
  end_at      timestamptz,
  created_at  timestamptz not null default now(),
  constraint events_all_day_dates check (
    (all_day and start_date is not null and end_date is not null and end_date >= start_date)
    or
    (not all_day and start_at is not null and end_at is not null and end_at >= start_at)
  )
);

create index if not exists events_user_start_at_idx on public.events (user_id, start_at);
create index if not exists events_user_start_date_idx on public.events (user_id, start_date);

-- =========================================================
-- user_settings: 区分ごとの色など
-- =========================================================
create table if not exists public.user_settings (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  colors      jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- =========================================================
-- 権限とRLS
-- =========================================================
grant select, insert, update, delete on public.tasks         to authenticated;
grant select, insert, update, delete on public.routine_logs  to authenticated;
grant select, insert, update, delete on public.events        to authenticated;
grant select, insert, update, delete on public.user_settings to authenticated;

alter table public.tasks         enable row level security;
alter table public.routine_logs  enable row level security;
alter table public.events        enable row level security;
alter table public.user_settings enable row level security;

-- tasks
create policy "tasks_select_own" on public.tasks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "tasks_insert_own" on public.tasks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "tasks_update_own" on public.tasks
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "tasks_delete_own" on public.tasks
  for delete to authenticated using ((select auth.uid()) = user_id);

-- routine_logs（自分のタスクにしか記録を付けられない）
create policy "routine_logs_select_own" on public.routine_logs
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "routine_logs_insert_own" on public.routine_logs
  for insert to authenticated with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.tasks t
      where t.id = task_id and t.user_id = (select auth.uid())
    )
  );
-- upsert（同じ日に二重で記録したとき）に必要
create policy "routine_logs_update_own" on public.routine_logs
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1 from public.tasks t
      where t.id = task_id and t.user_id = (select auth.uid())
    )
  );
create policy "routine_logs_delete_own" on public.routine_logs
  for delete to authenticated using ((select auth.uid()) = user_id);

-- events
create policy "events_select_own" on public.events
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "events_insert_own" on public.events
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "events_update_own" on public.events
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "events_delete_own" on public.events
  for delete to authenticated using ((select auth.uid()) = user_id);

-- user_settings
create policy "user_settings_select_own" on public.user_settings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "user_settings_insert_own" on public.user_settings
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "user_settings_update_own" on public.user_settings
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
