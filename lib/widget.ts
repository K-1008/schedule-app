/**
 * iPhone ウィジェット（Scriptable）に渡す「今日」のまとめ。画面の「今日」と同じ selectDay を使う。
 * 純粋な関数（DBや画面に依存しない）。
 */
import { addDays, formatMd, isOverdue, toJst, type Ymd } from "./date.ts";
import { selectDay, type ScheduleData } from "./schedule.ts";
import type { Colors, ScheduleEvent, Task } from "./types.ts";
import { isEventColor } from "./colors.ts";

export type WidgetItem = { title: string; sub?: string; overdue?: boolean; /** 予定だけの色（あるときだけ） */ color?: string };
export type WidgetSection = {
  key: "today" | "event" | "routine" | "deadline";
  label: string;
  color: string;
  count: number;
  items: WidgetItem[];
};
export type WidgetData = {
  date: Ymd;
  dateLabel: string;
  /** 今日か明日か（ウィジェットの見出しに使う） */
  relative: "today" | "tomorrow";
  overdueColor: string;
  sections: WidgetSection[];
};

/** 1区分あたりに送る行数の上限（大きいウィジェットでも収まる数） */
export const WIDGET_MAX_ITEMS = 8;

function hm(time: string): string {
  return time.slice(0, 5);
}

/** 予定の時間: その日に始まる時間指定の予定だけ開始時刻（10:00）。終日・前の日から続くものは出さない */
function eventSub(e: ScheduleEvent, day: Ymd): string | undefined {
  if (e.all_day || !e.start_at) return undefined;
  const s = toJst(e.start_at);
  return s.date === day ? s.time : undefined;
}

/** 締め切り: 今日なら「今日 18:00」、明日なら「明日」、ほかは「12月20日 18:00」 */
function deadlineItem(t: Task, day: Ymd, today: Ymd, now: Date): WidgetItem {
  const due = t.due_date ?? day;
  const when = due === today ? "今日" : due === addDays(today, 1) ? "明日" : formatMd(due, false);
  return {
    title: t.title,
    sub: t.due_time ? `${when} ${hm(t.due_time)}` : when,
    overdue: isOverdue(due, t.due_time, now),
  };
}

const withSub = (title: string, sub: string | undefined): WidgetItem => (sub ? { title, sub } : { title });

export function buildWidgetData(
  data: ScheduleData,
  colors: Colors,
  overdueColor: string,
  today: Ymd,
  now: Date,
  day: Ymd = today,
): WidgetData {
  const s = selectDay(data, day, today);
  const prefix = day === today ? "今日" : "明日";
  const section = (key: WidgetSection["key"], label: string, items: WidgetItem[]): WidgetSection => ({
    key,
    label,
    color: colors[key],
    count: items.length,
    items: items.slice(0, WIDGET_MAX_ITEMS),
  });
  return {
    date: day,
    dateLabel: formatMd(day),
    relative: day === today ? "today" : "tomorrow",
    overdueColor,
    sections: [
      section(
        "today",
        `${prefix}のタスク`,
        s.today.active.map((t) => withSub(t.title, t.do_date && t.do_date < today ? "繰り越し" : undefined)),
      ),
      section(
        "event",
        `${prefix}の予定`,
        s.event.map((e) => {
          const item = withSub(e.title, eventSub(e, day));
          return isEventColor(e.color) ? { ...item, color: e.color.toLowerCase() } : item;
        }),
      ),
      section("routine", "定期タスク", s.routine.active.map((t) => ({ title: t.title }))),
      section("deadline", "締め切り", s.deadline.active.map((t) => deadlineItem(t, day, today, now))),
    ],
  };
}
