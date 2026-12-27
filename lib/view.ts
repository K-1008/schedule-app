import { addDays, addMonths, monthGrid, weekDays, type Ymd } from "./date.ts";

/** 上部で切り替える表示（日・週・月） */
export type View = "day" | "week" | "month";

/** 最後に選んだ表示を覚えておく Cookie（サーバーが最初の画面をその表示で作るため） */
export const VIEW_COOKIE = "view";

export function parseView(value: string | undefined): View {
  return value === "week" || value === "month" ? value : "day";
}

/** 画面に出す期間 */
export function viewRange(view: View, date: Ymd): [Ymd, Ymd] {
  if (view === "day") return [date, date];
  if (view === "week") {
    const w = weekDays(date);
    return [w[0], w[6]];
  }
  const g = monthGrid(date);
  return [g[0][0], g.at(-1)![6]];
}

/**
 * 取りに行く期間。表示より前後に1つずつ広げる（前の日・次の日、前後の週、前後の月）。
 * スワイプや矢印で移ったとき、手元のデータにもう入っているので中身がそろった状態で出る（裏で取り直す）。
 * サーバー（app/page.tsx）と画面（Dashboard）で同じ期間を使う
 */
export function fetchRange(view: View, date: Ymd): [Ymd, Ymd] {
  const [from, to] = viewRange(view, date);
  if (view === "day") return [addDays(from, -1), addDays(to, 1)];
  if (view === "week") return [addDays(from, -7), addDays(to, 7)];
  return [viewRange("month", addMonths(date, -1))[0], viewRange("month", addMonths(date, 1))[1]];
}
