/**
 * Claude（MCP）から届いたトークンの確認。
 * Supabase の OAuth サーバーが発行したアクセストークン（＝そのユーザーのJWT）を Supabase で確かめ、
 * 以後のDB操作はそのユーザーとして行う（RLS がそのまま効く）。secret キーは使わない。
 */
import type { AuthInfo } from "@modelcontextprotocol/server";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** トークンの持ち主として読み書きするクライアント（リクエストごとに作る） */
export function userClient(token: string): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export async function verifyToken(_req: Request, token?: string): Promise<AuthInfo | undefined> {
  if (!token) return undefined;
  try {
    // 署名と有効期限を確かめる（非対称鍵ならその場で、そうでなければ Supabase に問い合わせる）
    const { data, error } = await userClient(token).auth.getClaims(token);
    const claims = data?.claims;
    if (error || !claims?.sub || claims.role !== "authenticated") return undefined;
    return {
      token,
      clientId: typeof claims.client_id === "string" ? claims.client_id : "session",
      scopes: [],
      expiresAt: typeof claims.exp === "number" ? claims.exp : undefined,
      extra: { userId: claims.sub },
    };
  } catch {
    return undefined;
  }
}

/** Supabase Auth（認可サーバー）の issuer */
export function authServerUrl(): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/auth/v1`;
}
