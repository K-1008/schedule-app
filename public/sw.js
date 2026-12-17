// スケジュールアプリの Service Worker。
// 目的: ホーム画面から開いたとき、前回の画面をすぐ出し（黒い画面を短くする）、最新の画面は裏で取ってきて次回に使う。
// - トップ（/）の画面: 端末に残した前回分をすぐ返し、裏でサーバーから取り直して入れ替える。
//   データは画面側（Dashboard）がログインを確かめてから読み直すので、古いまま残らない。
//   画面を残すときは、その画面が読むファイル（/_next/static/）も一緒に残す（公開し直しても古い画面が動くように）。
// - /_next/static/ のファイル（名前に版が入っていて中身が変わらない）: 端末に残したものを使う。
// - それ以外（API・ログイン・設定など）: 何もしない（いつもどおりサーバーへ）。
// ログアウト・ログイン時は画面側から "clear-pages" が届き、残した画面を消す（components/service-worker.tsx）。

const PAGE_CACHE = "pages-v2";
const STATIC_CACHE = "static-v1";
const KEEP = [PAGE_CACHE, STATIC_CACHE];
// 公開し直すたびにファイル名が変わって増えるので、古いものから消して上限を保つ
const STATIC_MAX = 300;

// 消した回数。取り直しの途中で消されたら、その結果は残さない（ログアウト直後に前の画面を戻さないため）
let generation = 0;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (!KEEP.includes(key)) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "clear-pages") {
    generation++;
    event.waitUntil(caches.delete(PAGE_CACHE));
  }
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate" && url.pathname === "/") {
    event.respondWith(topPage(event, req));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(staticFile(req));
  }
});

/** ログイン画面へ移す応答か（ページの移動はリダイレクトを自分で追わないので opaqueredirect になる） */
function isRedirect(res) {
  return res.type === "opaqueredirect" || res.redirected || (res.status >= 300 && res.status < 400);
}

/** トップの画面: 前回分があればすぐ返し、裏で取り直す。なければサーバーから */
async function topPage(event, req) {
  const gen = generation;
  const cache = await caches.open(PAGE_CACHE);
  const cached = await cache.match("/");
  const fresh = fetch(req).then(async (res) => {
    if (isRedirect(res)) {
      // ログインが切れている: 残した画面（予定が入っている）を消す
      await cache.delete("/");
      return res;
    }
    if (res.ok && res.type === "basic") {
      const copy = res.clone();
      event.waitUntil(savePage(cache, copy, gen));
    }
    return res;
  });
  if (cached) {
    event.waitUntil(fresh.catch(() => undefined));
    return cached;
  }
  return fresh;
}

/** 画面と、その画面が読む /_next/static/ のファイルを残す */
async function savePage(cache, res, gen) {
  const html = await res.clone().text();
  if (gen !== generation) return; // 途中でログアウトした
  const files = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) || [])];
  const statics = await caches.open(STATIC_CACHE);
  await Promise.all(
    files.map(async (path) => {
      if (await statics.match(path)) return;
      try {
        const r = await fetch(path);
        if (r.ok) await statics.put(path, r);
      } catch {
        // 取れなかったファイルは、開いたときに取りに行く
      }
    }),
  );
  if (gen !== generation) return;
  await cache.put("/", res);
  await trimStatic(statics);
}

/** 版付きの静的ファイル: 端末にあればそれ、なければ取って残す */
async function staticFile(req) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(req);
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) {
    await cache.put(req, res.clone());
    await trimStatic(cache);
  }
  return res;
}

async function trimStatic(cache) {
  const keys = await cache.keys();
  for (const old of keys.slice(0, Math.max(0, keys.length - STATIC_MAX))) await cache.delete(old);
}
