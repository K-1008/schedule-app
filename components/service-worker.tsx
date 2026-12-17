"use client";

import { useEffect } from "react";

/**
 * public/sw.js を登録する（本番だけ）。前回開いた画面を端末に残し、次に開いたときすぐ出すため。
 * 開発中は古い画面が出て紛らわしいので登録しない。
 */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // 登録できなくても、ふつうに開けるので何もしない
    });
  }, []);
  return null;
}

/**
 * 端末に残した画面（ログインしていた人の予定が入っている）を消す。ログアウト・ログインのときに呼ぶ。
 * Service Worker にも知らせ、裏で取り直している途中の画面を残し直させない。
 */
export async function clearCachedPages(): Promise<void> {
  if (typeof navigator !== "undefined" && navigator.serviceWorker?.controller) {
    navigator.serviceWorker.controller.postMessage({ type: "clear-pages" });
  }
  if (typeof caches === "undefined") return;
  await caches.delete(PAGE_CACHE).catch(() => false);
}

/** public/sw.js の PAGE_CACHE と同じ名前 */
const PAGE_CACHE = "pages-v1";
