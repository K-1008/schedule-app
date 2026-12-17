// スケジュールアプリの iPhone ウィジェット（Scriptable 用）
// 今日のタスク・今日の予定・定期タスク・締め切りを区分の色で表示する。タップするとアプリが開く。
//
// 使い方は widget/README.md。初回だけ Scriptable の中でこのスクリプトを実行してログインする。
// ウィジェットの「Parameter」に「明日」と入れると、明日の予定を一覧で出す。
// パスワードは保存しない。保存するのはログインの印（トークン）だけで、iPhone のキーチェーンに入れる。
// 鍵やトークンはこのファイルに書かない（公開リポジトリに置くため）。

const APP_URL = "https://schedule-app-eight-gamma.vercel.app";

const SESSION_KEY = "schedule-app.session";
const CACHE_FILES = { today: "schedule-app-widget.json", tomorrow: "schedule-app-widget-tomorrow.json" };

// ---------- 見た目 ----------
const BG = Color.dynamic(new Color("#ffffff"), new Color("#1a2234"));
const INK = Color.dynamic(new Color("#2b3550"), new Color("#e3e8f2"));
const MUTED = Color.dynamic(new Color("#2b3550", 0.55), new Color("#e3e8f2", 0.55));
const SHORT_LABELS = { today: "タスク", event: "予定", routine: "定期", deadline: "締切" };

// ---------- ログインの印（キーチェーン） ----------
function loadSession() {
  if (!Keychain.contains(SESSION_KEY)) return null;
  try {
    return JSON.parse(Keychain.get(SESSION_KEY));
  } catch {
    return null;
  }
}

function saveSession(s) {
  Keychain.set(SESSION_KEY, JSON.stringify(s));
}

function clearSession() {
  if (Keychain.contains(SESSION_KEY)) Keychain.remove(SESSION_KEY);
}

// ---------- 通信 ----------
async function requestJson(url, { method = "GET", headers = {}, body } = {}) {
  const req = new Request(url);
  req.method = method;
  req.headers = headers;
  req.timeoutInterval = 20;
  if (body !== undefined) req.body = JSON.stringify(body);
  let json = null;
  try {
    json = await req.loadJSON();
  } catch {
    // 中身が JSON でないときは json を null のままにする（status で判断する）
  }
  const status = req.response ? req.response.statusCode : 0;
  return { status, json };
}

/** Supabase のログイン（password または refresh_token） */
async function supabaseToken(session, grant, body) {
  const res = await requestJson(`${session.supabaseUrl}/auth/v1/token?grant_type=${grant}`, {
    method: "POST",
    headers: { apikey: session.publishableKey, "Content-Type": "application/json" },
    body,
  });
  if (res.status === 200 && res.json && res.json.access_token) {
    return {
      ...session,
      access_token: res.json.access_token,
      refresh_token: res.json.refresh_token,
      expires_at: res.json.expires_at || Math.floor(Date.now() / 1000) + (res.json.expires_in || 3600),
    };
  }
  const err = new Error((res.json && (res.json.error_description || res.json.msg)) || `ログインに失敗しました（${res.status}）`);
  // 400/401 はログインの印が使えない（取り消し・期限切れ）。通信エラー（0）や 5xx は一時的
  err.loggedOut = res.status === 400 || res.status === 401;
  throw err;
}

async function login(email, password) {
  const res = await requestJson(`${APP_URL}/api/widget/config`);
  const c = res.json;
  if (res.status !== 200 || !c || typeof c.supabaseUrl !== "string" || !c.supabaseUrl.startsWith("https://") || !c.publishableKey) {
    throw new Error("アプリの設定を読み込めませんでした");
  }
  const session = await supabaseToken({ supabaseUrl: c.supabaseUrl, publishableKey: c.publishableKey }, "password", {
    email,
    password,
  });
  saveSession(session);
  return session;
}

/** 有効なアクセストークン。期限が近ければ更新して保存する */
async function accessToken(session, force = false) {
  if (!force && session.expires_at - 60 > Date.now() / 1000) return session;
  const next = await supabaseToken(session, "refresh_token", { refresh_token: session.refresh_token });
  saveSession(next);
  return next;
}

/** ログアウト: この端末のログインを Supabase 側でも取り消してから、キーチェーンから消す */
async function logout() {
  const session = loadSession();
  if (session) {
    try {
      await requestJson(`${session.supabaseUrl}/auth/v1/logout?scope=local`, {
        method: "POST",
        headers: { apikey: session.publishableKey, Authorization: `Bearer ${session.access_token}` },
      });
    } catch {
      // 通信できなくても端末からは消す
    }
  }
  clearSession();
}

/** ウィジェットの Parameter が「明日」なら明日、それ以外は今日 */
function dayFromParameter(param) {
  const p = (param || "").trim().toLowerCase();
  return p === "明日" || p === "tomorrow" ? "tomorrow" : "today";
}

/** その日のまとめを取る（day: "today" | "tomorrow"）。戻り値: { data } / { loggedOut: true } / { error } */
async function fetchDay(day) {
  let session = loadSession();
  if (!session) return { loggedOut: true };
  const url = day === "tomorrow" ? `${APP_URL}/api/widget?day=tomorrow` : `${APP_URL}/api/widget`;
  try {
    session = await accessToken(session);
    let res = await requestJson(url, { headers: { Authorization: `Bearer ${session.access_token}` } });
    if (res.status === 401) {
      // 期限内でも取り消されていることがあるので、1回だけ更新してやり直す
      session = await accessToken(session, true);
      res = await requestJson(url, { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (res.status === 401) {
        clearSession();
        return { loggedOut: true };
      }
    }
    if (res.status !== 200 || !res.json || !Array.isArray(res.json.sections)) {
      return { error: "読み込みに失敗しました" };
    }
    writeCache(day, res.json);
    return { data: res.json };
  } catch (e) {
    if (e.loggedOut) {
      clearSession();
      return { loggedOut: true };
    }
    return { error: "通信できませんでした" };
  }
}

// ---------- 前回の表示（通信できないとき用） ----------
function cachePath(day) {
  const fm = FileManager.local();
  return fm.joinPath(fm.cacheDirectory(), CACHE_FILES[day]);
}

function writeCache(day, data) {
  FileManager.local().writeString(cachePath(day), JSON.stringify(data));
}

function readCache(day) {
  const fm = FileManager.local();
  const path = cachePath(day);
  if (!fm.fileExists(path)) return null;
  try {
    return JSON.parse(fm.readString(path));
  } catch {
    return null;
  }
}

function removeCache() {
  const fm = FileManager.local();
  for (const day of Object.keys(CACHE_FILES)) {
    if (fm.fileExists(cachePath(day))) fm.remove(cachePath(day));
  }
}

// ---------- ウィジェットの組み立て ----------
function addText(stack, text, { size = 12, bold = false, color = INK, lines = 1 } = {}) {
  const t = stack.addText(text);
  t.font = bold ? Font.boldSystemFont(size) : Font.systemFont(size);
  t.textColor = color;
  t.lineLimit = lines;
  return t;
}

function colorBar(stack, hex, height) {
  const bar = stack.addStack();
  bar.size = new Size(4, height);
  bar.cornerRadius = 2;
  bar.backgroundColor = new Color(hex);
}

function newWidget() {
  const w = new ListWidget();
  w.backgroundColor = BG;
  w.url = APP_URL;
  w.setPadding(14, 14, 14, 14);
  // iOS が許す範囲で、15分ほどで読み直す
  w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
  return w;
}

function header(w, data, note) {
  const row = w.addStack();
  row.centerAlignContent();
  addText(row, data.relative === "tomorrow" ? `明日 ${data.dateLabel}` : data.dateLabel, { size: 14, bold: true });
  row.addSpacer();
  if (note) addText(row, note, { size: 10, color: MUTED });
}

/** 小: 区分ごとの件数 */
function buildSmall(w, data) {
  for (const s of data.sections) {
    w.addSpacer(5);
    const row = w.addStack();
    row.centerAlignContent();
    colorBar(row, s.color, 14);
    row.addSpacer(6);
    addText(row, SHORT_LABELS[s.key] || s.label, { size: 13 });
    row.addSpacer();
    const overdue = s.items.some((i) => i.overdue);
    addText(row, String(s.count), { size: 15, bold: true, color: overdue ? new Color(data.overdueColor) : INK });
  }
}

/** 中・大: 2×2 に区分を並べ、各区分の先頭 perCell 件を出す */
function buildGrid(w, data, perCell) {
  const order = ["today", "event", "routine", "deadline"];
  const byKey = {};
  for (const s of data.sections) byKey[s.key] = s;
  for (let r = 0; r < 2; r++) {
    w.addSpacer(8);
    const row = w.addStack();
    row.topAlignContent();
    for (let c = 0; c < 2; c++) {
      if (c === 1) row.addSpacer(10);
      const s = byKey[order[r * 2 + c]];
      const cell = row.addStack();
      cell.layoutVertically();
      if (s) buildCell(cell, s, perCell, data.overdueColor);
    }
  }
  w.addSpacer();
}

function buildCell(cell, s, perCell, overdueColor) {
  const head = cell.addStack();
  head.centerAlignContent();
  colorBar(head, s.color, 12);
  head.addSpacer(5);
  addText(head, s.label, { size: 11, bold: true });
  head.addSpacer(4);
  addText(head, String(s.count), { size: 11, color: MUTED });
  head.addSpacer();

  if (s.count === 0) {
    cell.addSpacer(2);
    addText(cell, "なし", { size: 11, color: MUTED });
    return;
  }
  const shown = s.items.slice(0, perCell);
  for (const item of shown) {
    cell.addSpacer(2);
    const line = cell.addStack();
    line.centerAlignContent();
    const color = item.overdue ? new Color(overdueColor) : INK;
    if (item.sub && s.key === "event") {
      addText(line, item.sub, { size: 10, color: MUTED });
      line.addSpacer(4);
    }
    addText(line, item.title, { size: 12, color });
    if (item.sub && s.key !== "event") {
      line.addSpacer(4);
      addText(line, item.sub, { size: 10, color: item.overdue ? color : MUTED });
    }
    line.addSpacer();
  }
  // 中サイズは高さが足りないので「ほか N件」は大サイズだけ（件数は見出しにある）
  const rest = s.count - shown.length;
  if (rest > 0 && perCell > 2) {
    cell.addSpacer(2);
    addText(cell, `ほか${rest}件`, { size: 10, color: MUTED });
  }
}

/** 明日の予定: 予定を一覧で出す（時間指定は開始時刻、終日は時刻なし） */
function buildEventList(w, data, maxLines) {
  const s = data.sections.find((x) => x.key === "event");
  w.addSpacer(8);
  if (!s || s.count === 0) {
    addText(w, "予定なし", { size: 12, color: MUTED });
    w.addSpacer();
    return;
  }
  const shown = s.items.slice(0, maxLines);
  for (const item of shown) {
    const line = w.addStack();
    line.centerAlignContent();
    colorBar(line, s.color, 14);
    line.addSpacer(6);
    if (item.sub) {
      addText(line, item.sub, { size: 11, color: MUTED });
      line.addSpacer(5);
    }
    addText(line, item.title, { size: 13 });
    line.addSpacer();
    w.addSpacer(4);
  }
  const rest = s.count - shown.length;
  if (rest > 0) addText(w, `ほか${rest}件`, { size: 10, color: MUTED });
  w.addSpacer();
}

function buildMessage(w, title, message) {
  addText(w, title, { size: 14, bold: true, lines: 2 });
  w.addSpacer(6);
  addText(w, message, { size: 12, color: MUTED, lines: 4 });
  w.addSpacer();
}

function createWidget(result, family, day = "today") {
  const w = newWidget();
  let data = result.data;
  let note = null;
  if (!data && result.error) {
    data = readCache(day);
    note = "前回の表示";
  }
  if (result.loggedOut) {
    buildMessage(w, "ログインが必要です", "Scriptable アプリでこのスクリプトを開き、ログインしてください。");
    return w;
  }
  if (!data) {
    buildMessage(w, "読み込めませんでした", result.error || "しばらくしてからもう一度お試しください。");
    return w;
  }
  header(w, data, note);
  const large = family === "large" || family === "extraLarge";
  if (day === "tomorrow") buildEventList(w, data, large ? 8 : family === "small" ? 3 : 4);
  else if (family === "small") buildSmall(w, data);
  else buildGrid(w, data, large ? 6 : 2);
  return w;
}

// ---------- アプリ内で実行したとき（ログイン・プレビュー） ----------
async function askLogin() {
  const a = new Alert();
  a.title = "スケジュールにログイン";
  a.message = "アプリと同じメールアドレスとパスワードを入れてください。パスワードは保存しません。";
  a.addTextField("メールアドレス");
  a.addSecureTextField("パスワード");
  a.addAction("ログイン");
  a.addCancelAction("キャンセル");
  if ((await a.presentAlert()) === -1) return false;
  const email = a.textFieldValue(0).trim();
  const password = a.textFieldValue(1);
  try {
    await login(email, password);
    return true;
  } catch (e) {
    const err = new Alert();
    err.title = "ログインできませんでした";
    err.message = e.message;
    err.addAction("OK");
    await err.presentAlert();
    return false;
  }
}

async function preview(family, day = "today") {
  const w = createWidget(await fetchDay(day), family, day);
  if (family === "small") await w.presentSmall();
  else if (family === "large") await w.presentLarge();
  else await w.presentMedium();
}

async function runInApp() {
  if (!loadSession()) {
    if (await askLogin()) await preview("medium");
    return;
  }
  const a = new Alert();
  a.title = "スケジュール ウィジェット";
  a.message = "ログイン済みです。ホーム画面にウィジェットを置き、このスクリプトを選んでください。Parameter に「明日」と入れると明日の予定を出します。";
  a.addAction("プレビュー（小）");
  a.addAction("プレビュー（中）");
  a.addAction("プレビュー（大）");
  a.addAction("プレビュー（明日の予定・中）");
  a.addDestructiveAction("ログアウト");
  a.addCancelAction("閉じる");
  const i = await a.presentAlert();
  if (i === 0) await preview("small");
  else if (i === 1) await preview("medium");
  else if (i === 2) await preview("large");
  else if (i === 3) await preview("medium", "tomorrow");
  else if (i === 4) {
    await logout();
    removeCache();
  }
}

// ---------- 入口 ----------
if (config.runsInWidget) {
  const day = dayFromParameter(args.widgetParameter);
  Script.setWidget(createWidget(await fetchDay(day), config.widgetFamily, day));
} else {
  await runInApp();
}
Script.complete();
