/**
 * iPhone ウィジェット（Scriptable）に渡す「今日」のまとめ。画面の「今日」と同じ selectDay を使う。
 * 純粋な関数（DBや画面に依存しない）。
 */
import { formatMd, isOverdue, toJst, type Ymd } from "./date.ts";
import { selectDay, type ScheduleData } from "./schedule.ts";
import type { Colors, ScheduleEvent, Task } from "./types.ts";

export type WidgetItem = { title: string; sub?: string; overdue?: boolean };
export type WidgetSection = {
  key: "today" | "event" | "routine" | "deadline";
  label: string;
  color: string;
  count: number;
  items: WidgetItem[];
};
export type WidgetData = { date: Ymd; dateLabel: string; overdueColor: string; sections: WidgetSection[] };

/** 1区分あたりに送る行数の上限（大きいウィジェットでも収まる数） */
export const WIDGET_MAX_ITEMS = 8;

function hm(time: string): string {
  return time.slice(0, 5);
}

/** 予定の時間: 終日 / 10:00〜11:00 / 前の日からなら 〜11:00 / 翌日までなら 23:00〜 */
function eventSub(e: ScheduleEvent, day: Ymd): string {
  if (e.all_day || !e.start_at || !e.end_at) return "終日";
  const s = toJst(e.start_at);
  const t = toJst(e.end_at);
  if (s.date === day && t.date === day) return `${s.time}〜${t.time}`;
  if (s.date === day) return `${s.time}〜`;
  if (t.date === day) return `〜${t.time}`;
  return "終日";
}

/** 締め切り: 今日なら「今日 18:00」、ほかは「12月20日 18:00」 */
function deadlineItem(t: Task, day: Ymd, now: Date): WidgetItem {
  const due = t.due_date ?? day;
  const when = due === day ? "今日" : formatMd(due, false);
  return {
    title: t.title,
    sub: t.due_time ? `${when} ${hm(t.due_time)}` : when,
    overdue: isOverdue(due, t.due_time, now),
  };
}

export function buildWidgetData(
  data: ScheduleData,
  colors: Colors,
  overdueColor: string,
  today: Ymd,
  now: Date,
): WidgetData {
  const s = selectDay(data, today, today);
  const section = (key: WidgetSection["key"], label: string, items: WidgetItem[]): WidgetSection => ({
    key,
    label,
    color: colors[key],
    count: items.length,
    items: items.slice(0, WIDGET_MAX_ITEMS),
  });
  return {
    date: today,
    dateLabel: formatMd(today),
    overdueColor,
    sections: [
      section(
        "today",
        "今日のタスク",
        s.today.active.map((t) => (t.do_date && t.do_date < today ? { title: t.title, sub: "繰り越し" } : { title: t.title })),
      ),
      section("event", "今日の予定", s.event.map((e) => ({ title: e.title, sub: eventSub(e, today) }))),
      section("routine", "定期タスク", s.routine.active.map((t) => ({ title: t.title }))),
      section("deadline", "締め切り", s.deadline.active.map((t) => deadlineItem(t, today, now))),
    ],
  };
}
