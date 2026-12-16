import { diffDays, formatMd, isOverdue, toJst, type Ymd } from "@/lib/date";
import type { ScheduleEvent, Task } from "@/lib/types";

/** 予定の時間表示（その日から見た表示） */
export function eventTimeLabel(e: ScheduleEvent, day: Ymd): string {
  if (e.all_day) {
    if (e.start_date && e.end_date && e.start_date !== e.end_date) {
      return `終日（${formatMd(e.start_date, false)}〜${formatMd(e.end_date, false)}）`;
    }
    return "終日";
  }
  if (!e.start_at || !e.end_at) return "";
  const s = toJst(e.start_at);
  const en = toJst(e.end_at);
  const start = s.date === day ? s.time : `${formatMd(s.date, false)} ${s.time}`;
  const end = en.date === day ? en.time : `${formatMd(en.date, false)} ${en.time}`;
  return `${start}〜${end}`;
}

/** 週表示などの短い時間表示 */
export function eventShortTime(e: ScheduleEvent, day: Ymd): string {
  if (e.all_day) return "終日";
  if (!e.start_at) return "";
  const s = toJst(e.start_at);
  return s.date === day ? s.time : "〜";
}

export function dueTimeText(t: Task): string {
  return t.due_time ? t.due_time.slice(0, 5) : "終日";
}

/** 締め切りの表示: "12月20日(日) 18:00 · あと4日" */
export function deadlineInfo(t: Task, today: Ymd, now: Date): { text: string; overdue: boolean } {
  if (!t.due_date) return { text: "", overdue: false };
  const overdue = !t.done && isOverdue(t.due_date, t.due_time, now);
  const days = diffDays(today, t.due_date);
  const rel = overdue ? "期限切れ" : days === 0 ? "今日まで" : days === 1 ? "明日まで" : `あと${days}日`;
  return { text: `${formatMd(t.due_date)} ${dueTimeText(t)} · ${rel}`, overdue };
}
