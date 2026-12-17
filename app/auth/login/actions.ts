"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-next";

/** 失敗したときの文言と、入れ直さずに済むよう入力したメールアドレス */
export type LoginState = { error: string; email: string } | null;

/**
 * ログイン。サーバーでログインし、ログインの印（Cookie）をサーバーの応答で付ける。
 * ブラウザの JavaScript で付けた Cookie は Safari が7日ほどで消すため、iPhone の Safari で
 * 何度もログインを求められていた。サーバーが付けた Cookie はその制限を受けない。
 * Server Action なので、Next.js が呼び出し元が同じサイトか（Origin）を確かめる。
 */
export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "メールアドレスとパスワードを入力してください", email };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: error.message, email };

  // ?next= があればそこへ戻る（Claudeとの接続の許可画面など。サイト内のパスだけ）
  redirect(safeNext(String(formData.get("next") ?? ""), "https://app.invalid"));
}
