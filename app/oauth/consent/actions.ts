"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

/**
 * 許可画面の「許可する」「許可しない」。
 * Server Action なので、Next.js が呼び出し元が同じサイトか（Origin）を確かめる。
 * 他のサイトからこっそり「許可」を押させる攻撃（CSRF）を防ぐため、フォームの送り先を API ルートにしない。
 */
export async function decide(formData: FormData) {
  const id = String(formData.get("authorization_id") ?? "");
  const approve = formData.get("decision") === "approve";
  if (!id) redirect(`/auth/error?error=${encodeURIComponent("接続の情報がありません")}`);

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect(`/auth/login?next=${encodeURIComponent(`/oauth/consent?authorization_id=${id}`)}`);

  const options = { skipBrowserRedirect: true };
  const { data, error } = approve
    ? await supabase.auth.oauth.approveAuthorization(id, options)
    : await supabase.auth.oauth.denyAuthorization(id, options);
  if (error || !data?.redirect_url) {
    redirect(`/auth/error?error=${encodeURIComponent(error?.message ?? "許可の処理に失敗しました")}`);
  }
  // Supabase が返した、接続元アプリ（Claude）の登録済みの戻り先へ
  redirect(data.redirect_url);
}
