---
name: phase-done
description: フェーズの作業が終わったときの確認と記録
disable-model-invocation: true
---
1. `npm test`、`npm run lint`、`npm run build` を順に実行し、すべて通るまで直す
2. 組み込みの `/security-review` を実行する（鍵のハードコード、RLS漏れ、`NEXT_PUBLIC_` の付け間違いを重点的に）
3. `git status` で `.env.local` や鍵がコミット対象にないことを確かめる
4. 手順書の「完了の目安」を、ユーザーが一つずつ確かめる手順として出す
5. CLAUDE.md の「進捗」を書き換え、コミットメッセージを提案する
