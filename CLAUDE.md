# スケジュールアプリ

@AGENTS.md

## 目的
今日のタスク・今日の予定・定期タスク・締め切りを1画面で見る個人用アプリ。
「日」「週」「月」の表示を切り替えられる。iPhone（PWA）とPCで使う。
ClaudeからもMCPサーバー（/api/mcp）経由で予定やタスクを操作できる。

## 技術
Next.js（App Router）/ TypeScript / Tailwind CSS / Supabase（PostgreSQL + Auth、メールとパスワードでログイン）
テンプレートは `create-next-app -e with-supabase`。Supabaseクライアントは `lib/supabase/{client,server}.ts` を使う。
公開は Vercel（main に push すると自動で再デプロイ）。サーバー（関数）は Supabase（東京 ap-northeast-1）に合わせて東京 hnd1 に置く（vercel.json）。Claude連携は mcp-handler 2.x（MCP SDK v2）+ Supabase Auth の OAuth 2.1 サーバー

## 画面のルール
- PCは上部のボタンで2×2と4列を切り替える（最初は2×2、選んだ配置は localStorage に保存）。4列では列が狭いので、見出しの「追加」を「＋」だけにして見出しを折り返さない。スマホは下部タブで区分を切り替える
- 上部で「日」「週」「月」を切り替える（今日かどうかは日付の横の「今日」で示すので、タブは「日」）。最後に選んだ表示は Cookie（view、lib/view.ts）に覚え、開き直したり更新したりしてもその表示で始める（サーバーが読んでその表示の分を先に取る。日付は今日から）
  - 週: 月曜始まりの7日を横並び。各日に予定・do_date がその日のタスク・due_date がその日の締め切り・その曜日の定期タスクを区分の色で出す。スマホは1画面に3日分の幅で横スクロールし、列の切れ目で止まる。開いたときと週を変えたときは今日（ほかの週は月曜）の列を左端に出す
  - 月: カレンダーのマス目。各日のタイトルを出す（スマホは2件まで、超えた分は「+N件」）。PC（md 以上）は最終週まで1画面に収まるよう、画面の高さからマスの高さと出す件数を決める（components/schedule/month-view.tsx の useFitRows。低すぎるときだけスクロール）。PCはマスの中の付箋を押すとその項目をすぐ開く（予定・タスクは編集画面、復習は復習アプリ、「復習 遅れ N件」は日の表示）。付箋以外の所や日付を押すとそのマスの横に小さな窓（DayPopover。カレンダーの大きさは変えない）でその日の一覧を出す（復習アプリの復習も日の表示と同じく今日のタスクの後に出す。右上の「×」・窓の外・Escape・スクロール・同じ日をもう一度押すと閉じる。編集画面の中を押しても閉じない）。スマホは日付を押すとその日を選び（月の画面のまま）、カレンダーの下にその日の予定・締め切り・今日のタスク・定期タスクの一覧を出す（チェック・編集・「追加」・「この日を開く」で日の表示へ）。右下の「＋」も選んだ日に追加。月を変えたら今月は今日・ほかの月は1日を選ぶ
  - 月に出す区分は区分ボタンで選ぶ（PCは年月の行の右、スマホはカレンダーの上）（予定・締め切り・今日のタスク・定期タスク。初期値は予定と締め切り、最後の1つは消せない）。user_settings.month_categories に保存（端末共通）。いつかやるは日付がないので選べない
- 祝日（振替休日・国民の休日を含む）は日付と名前をピンク（--holiday、赤は期限切れ専用なので使わない）で出す。日・週・月の表示。lib/holidays.ts で計算（2020〜2099年、外のサービスは使わない、テストあり）
- 4区分は色で分け、見出しと左端の線に付ける。初期色は今日のタスク紫・今日の予定緑・定期タスクオレンジ・締め切り青。赤は期限切れ専用（色の選択肢に入れない）
- 色は設定画面（/settings）で変えられ、user_settings に保存する（アカウント単位で端末共通）。押した時点で保存し、失敗したら最後に保存できた色に戻す。色はCSS変数で一元管理する
- 日の表示では、1つの区分に最初から出す件数を設定画面で選ぶ（5件・10件・すべて。初期値5件、端末ごとに localStorage。lib/row-limit.ts）。超えた分は区分の下の「すべて表示（あと N 件）」で開く。いつかやるの欄は畳まない
- ログアウトは押し間違えないよう設定画面の一番下に置き、押したら確認を出す
- 確認はブラウザの confirm() を使わず components/ui/confirm-dialog.tsx の useConfirm() で出す（見た目をアプリに合わせるため）。チェックボックスも components/ui/checkbox.tsx を使う。日付・時刻の入力欄は、開いたときの選択画面はブラウザのまま（スマホで選びやすいため）
- 編集画面は、入力途中で閉じようとしたら（×・キャンセル・背景・Escape）「破棄して閉じますか？」と確かめる。キーボードを自動で出すのは新しく作るときだけ。開いている間は後ろの画面をスクロールさせない
- 表示期間を切り替えた直後は、取り終わるまで前の期間の中身を薄くして「読み込み中…」を出す（何も無いように見せない）。読み込めないときは赤い帯に「再読み込み」を出し、オフラインならそう伝える。電波が戻ったら自動で読み直す
- 今日のタスクと定期タスクはチェックすると薄くなって消え、7秒「元に戻す」を出す。押し間違いに備え、各区分の下の「完了済み（今日）」の折りたたみからも戻せる
- 定期タスクは weekdays（0=日〜6=土）で曜日指定し、指定曜日にだけ表示する。完了は routine_logs に記録し、次の指定曜日にまた出る
- 未完了の今日のタスクは翌日に繰り越す（do_date が今日以前かつ未完了を表示）。各行の「明日へ」で表示中の日の翌日に回せる（元に戻す付き）
- スマホは「今日」「月」の表示で横スワイプすると前後の日・月へ移る（左へ＝次、右へ＝前。components/schedule/use-swipe.ts）。週は週の中を横スクロールするので付けない。画面の端から始めた動きは無視する
- 週表示（PC）では今日のタスク・締め切り・予定をドラッグで別の日へ動かせる（予定は時刻と長さを保つ）。定期タスク・完了済み・繰り返しの予定は動かせない
- 締め切りは「終日」か「時刻指定」。近い順に並べる。期限切れは赤: 終日は due_date の翌日0時から、時刻指定はその時刻を過ぎたら。今日が締め切りなら期限切れにしない
- 予定は1件ずつ色を選べる（events.color。編集画面の「色」で設定画面と同じ選択肢から。空なら「予定」の区分の色。赤は不可）。日・週・月・月の窓・ウィジェットの付箋や丸に使い、見出しは区分の色のまま。lib/colors.ts の eventColor を通す
- PCのキーボード操作: ← → 前後・t 今日・d/w/m 日週月・n 追加（右下の「＋」と同じ）・? 一覧。入力中・編集画面や確認が開いているとき・Ctrl などと一緒のときは効かない。一覧は上部の設定の左の薄いキーボードの印（components/schedule/keyboard-help.tsx、PCだけ）
- 予定はGoogleカレンダーのように「終日」か「開始〜終了の日時」を選ぶ。複数日にまたがってよく、またがる日すべてに表示する
- 予定の時刻の表示（日・週・月・ウィジェット共通）: その日に始まる時間指定の予定だけ開始時刻（10:00）を出す。終日・前の日から続くものは何も出さない（components/schedule/format.ts の eventShortTime）
- 予定は「毎日・毎週（曜日を選ぶ）・毎月（同じ日、無い月は飛ばす）」で繰り返せる。行の日時が1回目、終わりの日は任意。1回だけ「休み」にでき（repeat_skips）、内容や時間の変更はすべての回に反映する（1回だけの変更は作らない）。どの日に出るかは lib/schedule.ts の occurrenceOn で決める
- 「いつかやる」は日付の決まっていないタスク。PCは右側に折りたためる欄（見出しの行の「≫」で閉じる。欄の上に1行足すとほかの区分と高さがずれるため。閉じると右端に細いつまみだけ残る。つまみは区分の上端の高さに固定）。今日の表示では横の列で開閉を localStorage に保存、週・月の表示ではカレンダーを縮めないよう最初は閉じておき、開くと右からかぶせて出す。スマホは下部タブの5つ目。「今日やる」で今日のタスクへ、日付を決めるときは「この日にやる」（today）か「この日までにやる」（deadline）を選んで移す。移したときも「元に戻す」を出す
- 画面の文言は日本語
- アイコンは app/icon.svg（4区分の色を2×2）。favicon.ico と apple-icon.png はここから作る
- PWA: app/manifest.ts（standalone）。ホーム画面用アイコンは public/icons/（icon-192・icon-512・maskable-512、icon.svg から作る）。manifest.webmanifest はログイン前でも取れるよう proxy.ts の確認から外している
- 起動画面: public/splash/（iPhone の画面サイズごと・ライト/ダーク別。icon.svg を方眼の下地に置いたもの）を app/layout.tsx の appleWebApp.startupImage で指定。iOS はホーム画面に追加したときに読むので、変えたら追加し直す
- Service Worker: public/sw.js（components/service-worker.tsx で本番だけ登録）。トップ（/）は前回の画面をすぐ出して裏で取り直す。/_next/static は端末に残す。API・ログインなどは触らない。ログアウトで残した画面を消す。端末に残した画面から開いたときは Dashboard がログインを確かめて読み直す（initialAt が古い）。sw.js は proxy.ts の確認から外している
- トップ（/）も proxy.ts でログインを確かめる（未ログインならログイン画面へ移す。Service Worker が残した画面を消す合図になる）
- スマホ: 入力欄の文字は16px以上（text-base md:text-sm）。16px未満だと iPhone が入力時に画面を拡大してずれる
- スマホ: 押せる所は44px以上（PCは md: で小さく戻す）。下のホームバー分は env(safe-area-inset-bottom) で空ける
- 追加: 右下の「＋」。今日の表示（スマホのみ）はいま開いている区分に、週・月（PCも）は表示中の日に予定として開く。週は各日の見出しの「＋」、月はマスにマウスを乗せると出る「＋」でもその日に追加できる（種類は編集画面で変えられる）

## 開発のルール
- 日付は必ず Asia/Tokyo で判定する（サーバーはUTC）。日付計算は `lib/date.ts` の関数を通す。`new Date().toISOString().slice(0,10)` のようなUTC前提の書き方をしない。週は月曜始まり
- 全テーブルでRLSを有効にし、`auth.uid() = user_id` で絞る
- DBの変更は supabase/migrations/ に日付付きSQLファイルで残す（ユーザーがSQL Editorで実行する）
- リポジトリは公開。鍵やトークンはコードに書かず環境変数から読む。secret（service_role）キーは使わない
- .env.local はコミットしない。コミットの前に `git status` と差分で鍵が入っていないか確かめる
- 最初に開く「今日」の分はサーバー（app/page.tsx）でログイン確認・設定と同時に取って Dashboard に渡す（画面が出てからスマホが取りに行く往復を省く）
- データは表示より前後に1つずつ広げて取る（日は前後の日・週は前後の週・月は前後の月。lib/view.ts の fetchRange を Dashboard と app/page.tsx で使う）。移ったときに手元のデータで中身がそろって出て、裏で取り直す
- 大きな変更の前は計画を出して確認を取る
- 内容を確定して修正を頼まれたら、確認の手順（テスト・ビルド・/code-review・鍵の確認）を済ませたうえで、聞かずに main までマージしてよい（ユーザーの了承済み）。内容が決まっていないとき・計画の確認中は今までどおり聞く
- RLSを変えたら supabase/checks/rls_check.sql をSQL Editorで実行し、ok がすべて true か確かめる

## Claude連携（MCP）
- 窓口は app/api/mcp/route.ts。ツールは lib/mcp/tools.ts（list_items / add_task / update_task / delete_task / complete_task / uncomplete_task / postpone_task / add_event / update_event / delete_event / skip_event_occurrence。予定の変更・削除は繰り返しならすべての回に効く。add_event・update_event の color で予定の色（色の名前）を付けられる。削除は1件ずつ（まとめて消すツールは作らない）。設定・アカウントの操作は入れない）、入力チェックと文章化は lib/mcp/core.ts（テストあり）
- 本人確認は lib/mcp/auth.ts: Supabase の OAuth サーバーが発行したトークンを getClaims で確かめ、そのトークンでDBを読み書きする（RLS が効く）。トークンがなければ 401
- /.well-known/oauth-protected-resource/api/mcp でログイン先（Supabase Auth）を知らせる。api/mcp と .well-known は proxy.ts のログイン確認から外している
- 許可画面は app/oauth/consent（Supabase の Authorization Path）。許可・拒否は Server Action（CSRF対策。API ルートにしない）
- ログイン後の行き先 ?next= は lib/safe-next.ts でサイト内のパスに限る
- ログインは Server Action（app/auth/login/actions.ts）。Cookie をサーバーの応答で付ける（JavaScript で付けた Cookie は iPhone の Safari が7日ほどで消すため）
- サイト全体を他サイトの iframe に表示させない（next.config.ts の headers）

## 復習アプリ（study-scheduler）との連携
- 復習アプリ（FSRSで復習日を決める自作アプリ）は同じ Supabase プロジェクトに study_ 付きの表（study_items・study_review_states・study_review_logs・study_settings）を持ち、ログインも共有する。表を作るSQLは復習アプリのリポジトリ（supabase/migrations/0004_shared_project.sql）にあり、こちらでは変更しない
- 日の表示の今日のタスクの欄に、復習の問題を1問ずつ並べる（lib/study.ts の selectStudyReviews・lib/data.ts の fetchStudyReviews）。今日は復習日が今日以前のもの（遅れを含む）、先の日はその日が復習日のもの、過去の日には出さない（やらなかった分は遅れとして今日に出る）。先の日の分は、今日の評価であとから増えることがある
- 週・月の表示にも、その日が復習日の問題を「復習」の印付きで出す（月は「今日のタスク」の区分を選んだとき）。遅れている分は多くなりがちなので、今日のマスに「復習 遅れ N件」とまとめて出し、押すと日の表示を開く。チェックの代わりに本の印。押すと復習アプリのその問題の画面を開く（評価 × △ ○ ◎ は復習アプリで付けるので、こちらでは完了にできない）。評価すると次に読み直したとき消える
- 復習アプリは1日の区切りが午前4時なので、復習日は4時間戻した日付で数える（studyDayOf）
- 表がまだ無いなど読めないときは空として扱い、スケジュールの表示は止めない
- 上部の設定の隣に「解いた問題を登録」（スマホはアイコンだけ）。押すと復習アプリのホームを別のタブで開き（/?add=1）、登録の入力欄にすぐ書ける。登録は復習アプリで行う（次の復習日の計算は復習アプリにしかないため、こちらに登録の処理は作らない）
- 復習アプリの場所は NEXT_PUBLIC_STUDY_APP_URL（省略時は https://study-scheduler-lemon.vercel.app）
- MCP の list_items にも「今日の復習」（先の日は「この日の復習」）として出す（id は付けない。完了の操作はできない）

## iPhone ウィジェット（Scriptable）
- スクリプトは widget/schedule-widget.js（1ファイル。鍵やトークンを書かない。使い方は widget/README.md）
- 予定は時間指定のときだけ開始時刻を出す（終日・前の日から続くものは時刻なし）。予定だけの色があれば頭に小さな丸
- ウィジェットの Parameter に「明日」と入れると、同じ4区分を明日の分で出す（見出しに「明日」の札と日付。GET /api/widget?day=tomorrow）
- 表示内容は GET /api/widget（Bearer は Supabase のログインのトークン、lib/mcp/auth.ts の verifyToken で確かめる）。中身は lib/widget.ts（selectDay を使う、テストあり）
- 初回ログイン用に /api/widget/config が Supabase の URL と publishable キー（公開の値）を返す。api/widget と api/widget/config は proxy.ts のログイン確認から外している
- ウィジェットはパスワードを保存しない。リフレッシュトークンを iPhone のキーチェーンに保存する

## デザイン（手帳・方眼ノート風）
- 下地は薄い方眼（20pxのマス目）。文字は紺のインク色、書体は Zen Maru Gothic の1書体
- 4区分の欄は `.sheet`（白い紙＋上に紺の太線）。見出しは `.sheet-title` で区分の色の蛍光ペンを引く。色は `--note-color` で渡す
- 欄の行の区切りは点線（`.note-rule`）。チェックは角丸の四角
- 週・月の予定やスマホのタブは小さな付箋ラベル（`.note`：区分の色を紙に混ぜた色）
- 同じ角丸カードを並べる・色付きの帯ヘッダー・「·」で文言をつなぐ、は使わない
- 色・線の値は app/globals.css の変数（--board, --grid-line, --note-base, --note-tint, --note-shadow）
- ダークモードは「夜のノート」（濃い紺の下地にうっすら方眼、少し明るい紺の紙）。値は globals.css の `.dark`。設定画面で「端末に合わせる／ライト／ダーク」を選び、端末ごとにブラウザへ保存（next-themes）

## スキルの使い分け
- DBのテーブル・列・RLSを変える → `db-change`（あわせて `supabase-postgres-best-practices`）
- Supabaseの認証・クライアント・エラー調査 → `supabase`
- Reactコンポーネントやデータ取得を書く・直す → `vercel-react-best-practices`
- 見た目（色・文字・余白・レイアウト）を決める・変える → `frontend-design`
- Next.jsのAPIや書き方に迷う → `node_modules/next/dist/docs/`（AGENTS.md）
- pushの前 → 組み込みの `/code-review` と `/security-review`
- フェーズの終わり → `/phase-done`（人が打ったときだけ動く）

## データモデル
| テーブル | 主な列 | 役割 |
|---|---|---|
| tasks | id, user_id, title, memo, kind（today / routine / deadline / someday）, weekdays（int[]）, do_date（date）, due_date（date）, due_time（time、空なら終日）, done, done_at, created_at | 今日のタスク・定期タスク・締め切り・いつかやる |
| routine_logs | id, task_id, user_id, done_on（date） | 定期タスクをその日に終えた記録（task_id + done_on で一意） |
| events | id, user_id, title, memo, all_day（bool）, start_date, end_date（date、終日用）, start_at, end_at（timestamptz、時間指定用）, repeat（none / daily / weekly / monthly）, repeat_weekdays（smallint[]、空なら1回目の曜日）, repeat_until（date）, repeat_skips（date[]）, color（text、#rrggbb、空なら区分の色） | 予定（繰り返しは行の日時が1回目） |
| user_settings | user_id（主キー）, colors（jsonb）, month_categories（text[]、初期値 {event,deadline}）, updated_at | 区分ごとの色・月表示に出す区分 |

colors の例: `{"today":"#8b5cf6","event":"#22c55e","routine":"#f97316","deadline":"#3b82f6"}`。行がなければ初期色。

4区分の取り出し条件（日付はすべて日本時間）:
- 今日のタスク: kind = today、do_date <= 今日、done = false
- 今日の予定: 終日なら start_date <= 今日 <= end_date、時間指定なら start_at〜end_at が今日にかかるもの
- 定期タスク: kind = routine、weekdays に今日の曜日を含み、今日の routine_logs がない
- 締め切り: kind = deadline、done = false、due_date → due_time 昇順（終日はその日の最後）
- いつかやる: kind = someday、done = false（日付なし。日・週・月のどの表示にも出さない）

## 進捗
フェーズ1（MVP）・フェーズ2（RLS確認・Vercel公開・README）・フェーズ3（PWA）・フェーズ4（MCP、claude.ai のカスタムコネクタで接続確認済み）完了。公開URL https://schedule-app-eight-gamma.vercel.app 。iPhone ウィジェット（Scriptable）も実機で表示を確認済み（今日・明日の両方）
