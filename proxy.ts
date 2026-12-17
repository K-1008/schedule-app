import { updateSession } from "@/lib/supabase/proxy";
import { type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - images - .svg, .png, .jpg, .jpeg, .gif, .webp
     * - manifest.webmanifest（PWAの設定。ログイン前でもホーム画面に追加できるよう、ログイン確認から外す）
     * - api/mcp と .well-known（Claude用の窓口。トークンで本人確認し、なければ 401 を返すのでログイン画面に飛ばさない）
     * - api/widget と api/widget/config（iPhoneウィジェット用。同じくトークンで本人確認する／公開の設定値だけ返す）
     * - sw.js（Service Worker。ログイン前でも取れないと登録できない。中身は公開のファイル）
     */
    "/((?!_next/static|_next/image|favicon.ico|manifest\\.webmanifest$|sw\\.js$|api/mcp$|api/widget(?:/config)?$|\\.well-known/|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
