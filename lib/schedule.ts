/**
 * 4区分の取り出しロジック（画面やDBに依存しない純粋な関数）
 * 日付はすべて日本時間の "YYYY-MM-DD"。
 */
import { addDays, dayRangeIso, dueSortKey, toJst, weekdayOf, type Ymd } from "./date.ts";
import type { RoutineLog, ScheduleEvent, Task } from "./types.ts";

export type ScheduleData = {
  tasks: Task[];
  logs: RoutineLog[];
  events: ScheduleEvent[];
};

export type Split<T> = { active: T[]; done: T[] };

export type DaySections = {
  today: Split<Task>;
  event: ScheduleEvent[];
  routine: Split<Task>;
  deadline: Split<Task>;
};

/**
 * 締め切りの出し方
 * - "all-undone": 未完了の締め切りをすべて近い順に（「今日」画面）
 * - "due-on-day": その日が締め切りのものだけ（別の日・週・月）
 */
export type DeadlineMode = "all-undone" | "due-on-day";

function doneOn(task: Task): Ymd | null {
  return task.done && task.done_at ? toJst(task.done_at).date : null;
}

export function routineLogKey(taskId: string, day: Ymd): string {
  return `${taskId}|${day}`;
}

/** 定期タスクがその日に表示対象か（指定曜日かつ、作成日以降） */
export function routineAppliesOn(task: Task, day: Ymd): boolean {
  return (
    task.kind === "routine" &&
    task.weekdays.includes(weekdayOf(day)) &&
    toJst(task.created_at).date <= day
  );
}

/** 予定がその日にかかっているか */
export function eventOnDay(event: ScheduleEvent, day: Ymd): boolean {
  if (event.all_day) {
    return !!event.start_date && !!event.end_date && event.start_date <= day && day <= event.end_date;
  }
  if (!event.start_at || !event.end_at) return false;
  const { start, end } = dayRangeIso(day);
  const s = new Date(event.start_at).getTime();
  const e = new Date(event.end_at).getTime();
  const ds = new Date(start).getTime();
  const de = new Date(end).getTime();
  // 開始が日の終わりより前で、終了が日の始まりより後（長さ0の予定は開始時刻で判定）
  return s < de && (e > ds || (s === e && s >= ds));
}

/** 予定の並び順: 終日が先、そのあと開始時刻順 */
export function compareEvents(a: ScheduleEvent, b: ScheduleEvent): number {
  if (a.all_day !== b.all_day) return a.all_day ? -1 : 1;
  const ka = a.all_day ? a.start_date ?? "" : a.start_at ?? "";
  const kb = b.all_day ? b.start_date ?? "" : b.start_at ?? "";
  return ka < kb ? -1 : ka > kb ? 1 : a.title.localeCompare(b.title, "ja");
}

export function compareDeadlines(a: Task, b: Task): number {
  const ka = dueSortKey(a.due_date ?? "9999-12-31", a.due_time);
  const kb = dueSortKey(b.due_date ?? "9999-12-31", b.due_time);
  return ka < kb ? -1 : ka > kb ? 1 : a.created_at.localeCompare(b.created_at);
}

function byCreated(a: Task, b: Task): number {
  return a.created_at.localeCompare(b.created_at);
}

/**
 * ある日の4区分を取り出す。
 * - 今日のタスク: 今日なら do_date <= 今日 の未完了（繰り越し）。未来の日は do_date がその日の未完了。
 *   完了済みは、その日に完了したもの。
 * - 予定: その日にかかるもの
 * - 定期タスク: 指定曜日のもの。その日の routine_logs があれば完了済み
 * - 締め切り: mode による。完了済みは、その日に完了したもの
 */
export function selectDay(
  data: ScheduleData,
  day: Ymd,
  today: Ymd,
  mode: DeadlineMode = day === today ? "all-undone" : "due-on-day",
): DaySections {
  const logged = new Set(data.logs.map((l) => routineLogKey(l.task_id, l.done_on)));

  const todayActive = data.tasks
    .filter((t) => {
      if (t.kind !== "today" || t.done || !t.do_date) return false;
      if (day === today) return t.do_date <= day;
      if (day > today) return t.do_date === day;
      return false; // 過去の日の未完了分は今日へ繰り越されている
    })
    .sort((a, b) => (a.do_date! < b.do_date! ? -1 : a.do_date! > b.do_date! ? 1 : byCreated(a, b)));
  const todayDone = data.tasks.filter((t) => t.kind === "today" && doneOn(t) === day).sort(byCreated);

  const routines = data.tasks.filter((t) => routineAppliesOn(t, day)).sort(byCreated);

  const deadlineActive = data.tasks
    .filter(
      (t) =>
        t.kind === "deadline" &&
        !t.done &&
        (mode === "all-undone" || t.due_date === day),
    )
    .sort(compareDeadlines);
  const deadlineDone = data.tasks
    .filter((t) => t.kind === "deadline" && doneOn(t) === day)
    .sort(compareDeadlines);

  return {
    today: { active: todayActive, done: todayDone },
    event: data.events.filter((e) => eventOnDay(e, day)).sort(compareEvents),
    routine: {
      active: routines.filter((t) => !logged.has(routineLogKey(t.id, day))),
      done: routines.filter((t) => logged.has(routineLogKey(t.id, day))),
    },
    deadline: { active: deadlineActive, done: deadlineDone },
  };
}

/** 曜日の配列を「毎日」「平日」「月・水・金」のような表示に */
export function weekdaysLabel(weekdays: number[]): string {
  const set = new Set(weekdays);
  if (set.size === 7) return "毎日";
  if (set.size === 5 && [1, 2, 3, 4, 5].every((d) => set.has(d))) return "平日";
  if (set.size === 2 && set.has(0) && set.has(6)) return "土日";
  const labels = ["日", "月", "火", "水", "木", "金", "土"];
  // 月曜始まりで並べる
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => set.has(d)).map((d) => labels[d]).join("・");
}

/**
 * 「いつかやる」: 日付のないタスク。日・週・月の表示には出ない。
 * 未完了はすべて（古い順）、完了済みは今日完了したもの。
 */
export function selectSomeday(data: ScheduleData, today: Ymd): Split<Task> {
  const someday = data.tasks.filter((t) => t.kind === "someday");
  return {
    active: someday.filter((t) => !t.done).sort(byCreated),
    done: someday.filter((t) => doneOn(t) === today).sort(byCreated),
  };
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** 予定を日数だけずらす（時刻と長さはそのまま）。日本時間に夏時間はないので24時間単位でずらせる */
export function shiftEvent(e: ScheduleEvent, days: number): ScheduleEvent {
  if (e.all_day) {
    return {
      ...e,
      start_date: e.start_date && addDays(e.start_date, days),
      end_date: e.end_date && addDays(e.end_date, days),
    };
  }
  const shift = (iso: string | null) => iso && new Date(new Date(iso).getTime() + days * DAY_MS).toISOString();
  return { ...e, start_at: shift(e.start_at), end_at: shift(e.end_at) };
}
