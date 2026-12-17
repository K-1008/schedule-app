-- 予定の繰り返し（毎日・毎週・毎月）を追加する
-- 予定の行そのもの（start_date / start_at）が1回目。そこから repeat の決まりで繰り返す。
--   repeat          : none（繰り返さない）/ daily / weekly / monthly
--   repeat_weekdays : 毎週のときの曜日（0=日〜6=土）。空なら1回目と同じ曜日
--   repeat_until    : 最後の日（日本時間の日付）。null ならずっと
--   repeat_skips    : 休みにした日（その回の開始日）
-- 新しいテーブルは作らないので、events の既存のRLSポリシー（自分の行だけ）がそのまま効く。

alter table public.events
  add column if not exists repeat text not null default 'none',
  add column if not exists repeat_weekdays smallint[] not null default '{}',
  add column if not exists repeat_until date,
  add column if not exists repeat_skips date[] not null default '{}';

alter table public.events drop constraint if exists events_repeat_check;
alter table public.events
  add constraint events_repeat_check
  check (
    repeat in ('none', 'daily', 'weekly', 'monthly')
    and repeat_weekdays <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  );

-- 繰り返しの予定は1回目の日付に関係なく読むので、その分だけ引ける索引を付ける
create index if not exists events_user_repeat_idx
  on public.events (user_id) where repeat <> 'none';
