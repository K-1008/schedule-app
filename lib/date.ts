/**
 * 日付ユーティリティ（すべて Asia/Tokyo 基準）
 *
 * 日付は "YYYY-MM-DD" の文字列（= 日本時間のカレンダー日付）で扱う。
 * 実行環境のタイムゾーン（サーバーはUTC）に左右されないよう、
 * Date のローカル時刻系メソッド（getDate, getHours など）は使わない。
 */

export type Ymd = string; // "YYYY-MM-DD"

const JST_OFFSET_MS = 9 * 60 * 60 * 1000; // 日本は夏時間なしで常に UTC+9
const DAY_MS = 24 * 60 * 60 * 1000;

export const WEEKDAY_LABELS = ["日", "月", "火", "水", "木", "金", "土"] as const;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** "YYYY-MM-DD" → UTC 0時の Date（曜日計算・日付の足し算用） */
function ymdToUtcDate(ymd: Ymd): Date {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function utcDateToYmd(date: Date): Ymd {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** ある瞬間を日本時間で見たときの日付と時刻 */
export function toJst(instant: Date | string): { date: Ymd; time: string } {
  const ms = new Date(instant).getTime() + JST_OFFSET_MS;
  const d = new Date(ms);
  return {
    date: utcDateToYmd(d),
    time: `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`,
  };
}

/** 日本時間の今日 */
export function todayJst(now: Date = new Date()): Ymd {
  return toJst(now).date;
}

/** 日本時間の日付＋時刻 → ISO文字列（UTC）。time 省略時は 00:00 */
export function jstToIso(date: Ymd, time = "00:00"): string {
  const [y, m, d] = date.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  return new Date(Date.UTC(y, m - 1, d, hh, mm) - JST_OFFSET_MS).toISOString();
}

export function addDays(ymd: Ymd, days: number): Ymd {
  return utcDateToYmd(new Date(ymdToUtcDate(ymd).getTime() + days * DAY_MS));
}

export function addMonths(ymd: Ymd, months: number): Ymd {
  const [y, m] = ymd.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1 + months, 1));
  return utcDateToYmd(first);
}

/** 曜日（0=日〜6=土） */
export function weekdayOf(ymd: Ymd): number {
  return ymdToUtcDate(ymd).getUTCDay();
}

/** その日を含む週の月曜日 */
export function startOfWeek(ymd: Ymd): Ymd {
  const wd = weekdayOf(ymd);
  return addDays(ymd, wd === 0 ? -6 : 1 - wd);
}

/** 月曜〜日曜の7日 */
export function weekDays(ymd: Ymd): Ymd[] {
  const start = startOfWeek(ymd);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function startOfMonth(ymd: Ymd): Ymd {
  return `${ymd.slice(0, 7)}-01`;
}

export function endOfMonth(ymd: Ymd): Ymd {
  return addDays(addMonths(ymd, 1), -1);
}

/** 月カレンダーのマス目（月曜始まり、前後の月の日も含めて週単位） */
export function monthGrid(ymd: Ymd): Ymd[][] {
  const first = startOfWeek(startOfMonth(ymd));
  const last = addDays(startOfWeek(endOfMonth(ymd)), 6);
  const weeks: Ymd[][] = [];
  for (let d = first; d <= last; d = addDays(d, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(d, i)));
  }
  return weeks;
}

/** 表示用: "12月16日(水)" */
export function formatMd(ymd: Ymd, withWeekday = true): string {
  const [, m, d] = ymd.split("-").map(Number);
  return withWeekday ? `${m}月${d}日(${WEEKDAY_LABELS[weekdayOf(ymd)]})` : `${m}月${d}日`;
}

/** 表示用: "2026年12月" */
export function formatYm(ymd: Ymd): string {
  const [y, m] = ymd.split("-").map(Number);
  return `${y}年${m}月`;
}

/** 日本時間の日 ymd の範囲 [開始, 終了) をISOで */
export function dayRangeIso(ymd: Ymd): { start: string; end: string } {
  return { start: jstToIso(ymd), end: jstToIso(addDays(ymd, 1)) };
}

/**
 * 締め切りが期限切れか。
 * - 終日（time なし）: due_date の翌日0時（日本時間）から期限切れ
 * - 時刻指定: その時刻を過ぎたら期限切れ
 */
export function isOverdue(dueDate: Ymd, dueTime: string | null, now: Date = new Date()): boolean {
  const t = now.getTime();
  if (dueTime) {
    return t > new Date(jstToIso(dueDate, dueTime.slice(0, 5))).getTime();
  }
  return t >= new Date(jstToIso(addDays(dueDate, 1))).getTime();
}

/** 締め切りの並び替え用キー（終日はその日の最後に並ぶ） */
export function dueSortKey(dueDate: Ymd, dueTime: string | null): string {
  return `${dueDate} ${dueTime ? dueTime.slice(0, 5) : "99:99"}`;
}

/** b - a の日数 */
export function diffDays(a: Ymd, b: Ymd): number {
  return Math.round((ymdToUtcDate(b).getTime() - ymdToUtcDate(a).getTime()) / DAY_MS);
}
