import { addDays, weekdayOf, type Ymd } from "./date.ts";

// 日本の祝日（「国民の祝日に関する法律」）。外のサービスに頼らず計算する。
// 2020年以降に対応（2020・2021年はオリンピックの特例で移った日を入れてある）。それより前は出さない。
// 春分・秋分の日は前の年に正式に決まるので、よく使われる近似式で求める（2099年まで）。

const FIRST_YEAR = 2020;
const LAST_YEAR = 2099;

const pad = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number): Ymd => `${y}-${pad(m)}-${pad(d)}`;

/** その月の第n月曜日（日） */
function nthMonday(y: number, m: number, n: number): number {
  const wd = weekdayOf(ymd(y, m, 1));
  return 1 + ((8 - wd) % 7) + (n - 1) * 7;
}

function equinox(y: number, base: number): number {
  return Math.floor(base + 0.242194 * (y - 1980) - Math.floor((y - 1980) / 4));
}

/** その年の国民の祝日（振替休日・国民の休日を除く） */
function baseHolidays(y: number): Map<Ymd, string> {
  const list: [number, number, string][] = [
    [1, 1, "元日"],
    [1, nthMonday(y, 1, 2), "成人の日"],
    [2, 11, "建国記念の日"],
    [2, 23, "天皇誕生日"],
    [3, equinox(y, 20.8431), "春分の日"],
    [4, 29, "昭和の日"],
    [5, 3, "憲法記念日"],
    [5, 4, "みどりの日"],
    [5, 5, "こどもの日"],
    [9, nthMonday(y, 9, 3), "敬老の日"],
    [9, equinox(y, 23.2488), "秋分の日"],
    [11, 3, "文化の日"],
    [11, 23, "勤労感謝の日"],
  ];
  if (y === 2020) {
    list.push([7, 23, "海の日"], [7, 24, "スポーツの日"], [8, 10, "山の日"]);
  } else if (y === 2021) {
    list.push([7, 22, "海の日"], [7, 23, "スポーツの日"], [8, 8, "山の日"]);
  } else {
    list.push([7, nthMonday(y, 7, 3), "海の日"], [8, 11, "山の日"], [10, nthMonday(y, 10, 2), "スポーツの日"]);
  }
  return new Map(list.map(([m, d, name]) => [ymd(y, m, d), name]));
}

const cache = new Map<number, Map<Ymd, string>>();

function holidaysOf(y: number): Map<Ymd, string> {
  const hit = cache.get(y);
  if (hit) return hit;
  const base = baseHolidays(y);
  const all = new Map(base);
  // 国民の休日: 前の日と次の日がどちらも祝日にはさまれた平日（例: 敬老の日と秋分の日の間）
  for (const day of base.keys()) {
    const mid = addDays(day, 1);
    if (!base.has(mid) && base.has(addDays(day, 2)) && weekdayOf(mid) !== 0) all.set(mid, "国民の休日");
  }
  // 振替休日: 祝日が日曜なら、そのあと最初の祝日でない日
  for (const day of base.keys()) {
    if (weekdayOf(day) !== 0) continue;
    let d = addDays(day, 1);
    while (all.has(d)) d = addDays(d, 1);
    all.set(d, "振替休日");
  }
  cache.set(y, all);
  return all;
}

/** 祝日ならその名前（例: "元日"）、そうでなければ null */
export function holidayName(day: Ymd): string | null {
  const y = Number(day.slice(0, 4));
  if (!(y >= FIRST_YEAR && y <= LAST_YEAR)) return null;
  return holidaysOf(y).get(day) ?? null;
}
