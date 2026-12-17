/**
 * iPhone ウィジェット（Scriptable）の初回ログイン用: Supabase の URL と publishable キーを返す。
 * どちらも NEXT_PUBLIC_（ブラウザに配っている公開の値）なので、渡しても問題ない。secret キーは返さない。
 */
export function GET() {
  return Response.json({
    supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL,
    publishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
}
