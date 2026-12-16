-- 「いつかやる」区分を追加する
-- 日付が決まっていないタスクを tasks.kind = 'someday' として保存する。
-- 新しいテーブルは作らないので、tasks の既存のRLSポリシー（自分の行だけ）がそのまま効く。

alter table public.tasks drop constraint if exists tasks_kind_check;
alter table public.tasks
  add constraint tasks_kind_check
  check (kind in ('today', 'routine', 'deadline', 'someday'));
