import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_COLORS } from "@/lib/colors";
import { decide } from "./actions";

/**
 * Claude などのアプリが「このアプリのデータを使わせて」と来たときの許可画面（Supabase OAuth サーバーの Authorization Path）。
 * ログインしていなければログイン画面を挟んで戻ってくる。
 */
export default function ConsentPage({ searchParams }: { searchParams: Promise<{ authorization_id?: string }> }) {
  return (
    <main className="flex min-h-svh items-center justify-center p-4">
      <Suspense fallback={<p className="text-sm text-muted-foreground">読み込み中…</p>}>
        <Consent searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

function Sheet({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      className="sheet w-full max-w-md p-6"
      style={{ "--note-color": DEFAULT_COLORS.event } as React.CSSProperties}
    >
      <h1 className="sheet-title mb-4 inline-block text-lg font-bold">{title}</h1>
      {children}
    </section>
  );
}

function hostOf(uri: string): string {
  try {
    return new URL(uri).host;
  } catch {
    return uri;
  }
}

async function Consent({ searchParams }: { searchParams: Promise<{ authorization_id?: string }> }) {
  const { authorization_id: id } = await searchParams;
  if (!id) {
    return (
      <Sheet title="接続の情報がありません">
        <p className="text-sm">Claude などのアプリの画面から、もう一度「接続」を押してください。</p>
      </Sheet>
    );
  }

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect(`/auth/login?next=${encodeURIComponent(`/oauth/consent?authorization_id=${id}`)}`);

  const { data: details, error } = await supabase.auth.oauth.getAuthorizationDetails(id);
  if (error || !details) {
    return (
      <Sheet title="接続を続けられません">
        <p className="text-sm">{error?.message ?? "接続の情報が見つかりません。"}</p>
        <p className="mt-2 text-sm text-muted-foreground">時間がたつと無効になります。アプリの画面から、もう一度「接続」を押してください。</p>
      </Sheet>
    );
  }
  // すでに許可済みなら、そのまま接続元に戻す
  if (!("authorization_id" in details)) redirect(details.redirect_url);

  const scopes = details.scope?.trim() ? details.scope.trim().split(/\s+/) : [];
  return (
    <Sheet title="接続を許可しますか？">
      <p className="text-sm">
        <strong className="text-base">{details.client.name || "名前のないアプリ"}</strong>
        が、このスケジュールアプリのあなたのデータを使おうとしています。
      </p>

      <dl className="note-rule mt-4 text-sm">
        <div className="flex gap-3 py-2">
          <dt className="w-24 shrink-0 text-muted-foreground">アカウント</dt>
          <dd className="break-all">{details.user.email}</dd>
        </div>
        <div className="flex gap-3 py-2">
          <dt className="w-24 shrink-0 text-muted-foreground">戻り先</dt>
          <dd className="break-all font-semibold">{hostOf(details.redirect_uri)}</dd>
        </div>
        {scopes.length > 0 && (
          <div className="flex gap-3 py-2">
            <dt className="w-24 shrink-0 text-muted-foreground">求める権限</dt>
            <dd>{scopes.join("、")}</dd>
          </div>
        )}
      </dl>

      <p className="mt-4 text-sm">
        許可すると、そのアプリはあなたとして予定やタスクを見たり、追加・完了・移動したりできます。
        自分で接続を始めたときだけ許可してください。
      </p>

      <form action={decide} className="mt-6 flex justify-end gap-2">
        <input type="hidden" name="authorization_id" value={details.authorization_id} />
        <button
          type="submit"
          name="decision"
          value="deny"
          className="h-11 rounded-md border px-4 text-sm hover:bg-foreground/5"
        >
          許可しない
        </button>
        <button
          type="submit"
          name="decision"
          value="approve"
          className="h-11 rounded-md bg-foreground px-5 text-sm font-semibold text-background"
        >
          許可する
        </button>
      </form>
    </Sheet>
  );
}
