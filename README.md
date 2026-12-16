# スケジュール

今日のタスク・今日の予定・定期タスク・締め切りの4区分を1画面で見られる、個人用のスケジュール管理アプリです。

- 技術: Next.js（App Router）/ TypeScript / Tailwind CSS / Supabase（PostgreSQL + Auth）
- 「今日」「週」「月」の表示切り替え、PCは2×2と4列の配置切り替え、スマホは下部タブ
- 日付はすべて日本時間（Asia/Tokyo）で判定

## 手元で動かす

1. `npm install`
2. `.env.example` を `.env.local` にコピーし、Supabase の URL と Publishable キーを入れる
3. Supabase の SQL Editor で `supabase/migrations/` の SQL をファイル名の古い順に1つずつ実行する
4. `npm run dev` で起動し、http://localhost:3000 を開く

テスト（日付計算と4区分の取り出し）: `npm test`
