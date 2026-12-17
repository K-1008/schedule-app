import { diffDays, formatMd, isOverdue, toJst, type Ymd } from "@/lib/date";
import type { ScheduleEvent, Task } from "@/lib/types";

/**
 * 予定の時間表示（日・週・月で共通）: その日に始まる時間指定の予定だけ開始時刻（10:00）。
 * 終日・前の日から続くものは何も出さない（ウィジェットの lib/widget.ts と同じ）
 */
export function eventShortTime(e: ScheduleEvent, day: Ymd): string {
  if (e.all_day || !e.start_at) return "";
  const s = toJst(e.start_at);
  return s.date === day ? s.time : "";
}

export function dueTimeText(t: Task): string {
  return t.due_time ? t.due_time.slice(0, 5) : "終日";
}

/** 締め切りの表示: "12月20日(日) 18:00（あと4日）" */
export function deadlineInfo(t: Task, today: Ymd, now: Date): { text: string; overdue: boolean } {
  if (!t.due_date) return { text: "", overdue: false };
  const overdue = !t.done && isOverdue(t.due_date, t.due_time, now);
  const days = diffDays(today, t.due_date);
  const rel = overdue ? "期限切れ" : days === 0 ? "今日まで" : days === 1 ? "明日まで" : `あと${days}日`;
  return { text: `${formatMd(t.due_date)} ${dueTimeText(t)}（${rel}）`, overdue };
}
