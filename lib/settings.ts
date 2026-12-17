import type { Category } from "./types";

/** 月表示に出せる区分（いつかやるは日付がないので出せない） */
export type MonthCategory = Extract<Category, "event" | "deadline" | "today" | "routine">;

/** 月表示のボタンの並び順。カレンダーのマスの中もこの順に並べる */
export const MONTH_CATEGORY_CHOICES: MonthCategory[] = ["event", "deadline", "today", "routine"];

/** 初期値: 予定と締め切り */
export const DEFAULT_MONTH_CATEGORIES: MonthCategory[] = ["event", "deadline"];

/** DBの値を検証する。列がない・配列でないときは初期値、知らない値は捨てる */
export function resolveMonthCategories(stored: unknown): MonthCategory[] {
  if (!Array.isArray(stored)) return [...DEFAULT_MONTH_CATEGORIES];
  return MONTH_CATEGORY_CHOICES.filter((c) => stored.includes(c));
}

/** 区分を出す／出さないを切り替える（最後の1つは消さない） */
export function toggleMonthCategory(current: MonthCategory[], c: MonthCategory): MonthCategory[] {
  if (current.includes(c)) {
    return current.length <= 1 ? current : current.filter((x) => x !== c);
  }
  return MONTH_CATEGORY_CHOICES.filter((x) => x === c || current.includes(x));
}
