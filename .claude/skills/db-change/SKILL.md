---
name: db-change
description: このアプリのSupabaseのテーブル・列・RLSポリシーを追加・変更するときに使う
---
1. `supabase/migrations/` に `YYYYMMDDHHMMSS_内容.sql` を新しく作る（実行済みの既存ファイルは書き換えない）
2. 新しいテーブルは `user_id uuid not null default auth.uid()`、`enable row level security`、`(select auth.uid()) = user_id` のポリシー（select/insert/update/delete）、`grant ... to authenticated` を付ける。upsert を使うなら update ポリシーも必要
3. 日付の列は日本時間の日付なら `date`、瞬間なら `timestamptz`
4. `lib/types.ts` の型と `lib/data.ts` を合わせて直す
5. CLAUDE.md の「データモデル」を更新する
6. 最後に、ユーザーが SQL Editor で実行する手順と、Table Editor で「RLS enabled」を確かめる手順を書く
