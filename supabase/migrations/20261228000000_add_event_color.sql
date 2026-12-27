-- 予定ごとの色を追加する
--   color : '#rrggbb'（設定画面と同じ選択肢から選ぶ）。null なら「予定」の区分の色
-- 新しいテーブルは作らないので、events の既存のRLSポリシー（自分の行だけ）がそのまま効く。

alter table public.events
  add column if not exists color text;

-- 画面の style に入れる値なので、形を DB でも縛る（赤 #dc2626 は期限切れ専用なので入れない）
alter table public.events drop constraint if exists events_color_check;
alter table public.events
  add constraint events_color_check
  check (color is null or (color ~ '^#[0-9a-f]{6}$' and color <> '#dc2626'));
