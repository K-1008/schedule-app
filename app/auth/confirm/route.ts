import { createClient } from "@/lib/supabase/server";
import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  // 外部サイトへ飛ばされないよう、サイト内のパスだけ許可する
  const next = safeNext(searchParams.get("next"), request.nextUrl.origin);

  if (token_hash && type) {
    const supabase = await createClient();

    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash,
    });
    if (!error) {
      // redirect user to specified redirect URL or root of app
      redirect(next);
    } else {
      // redirect the user to an error page with some instructions
      redirect(`/auth/error?error=${encodeURIComponent(error?.message ?? "")}`);
    }
  }

  // redirect the user to an error page with some instructions
  redirect(`/auth/error?error=${encodeURIComponent("確認リンクが正しくありません")}`);
}

/**
 * 確認後の行き先を、このサイトの中のパスだけに絞る。
 * 先頭の文字だけで判定すると「/<タブ>/evil.com」のような値を見逃す（ブラウザはタブを消して //evil.com と読む）ので、
 * ブラウザと同じ規則でURLとして解釈し、同じオリジンのときだけパス部分を使う。
 */
function safeNext(value: string | null, origin: string): string {
  if (!value) return "/";
  try {
    const url = new URL(value, origin);
    // 「/.//evil.com」のようにパスが // で始まると、もう一度読んだときに外部サイトになる
    if (url.origin !== origin || url.pathname.startsWith("//")) return "/";
    const path = url.pathname + url.search + url.hash;
    // 念のため、組み立てたパスをもう一度読んでも同じサイトか確かめる
    return new URL(path, origin).origin === origin ? path : "/";
  } catch {
    return "/";
  }
}
