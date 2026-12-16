import type { Ymd } from "./date";

export type TaskKind = "today" | "routine" | "deadline" | "someday";

/** 画面の区分（4区分 + 日付なしの「いつかやる」） */
export type Category = "today" | "event" | "routine" | "deadline" | "someday";

export const CATEGORIES: Category[] = ["today", "event", "routine", "deadline", "someday"];

export const CATEGORY_LABELS: Record<Category, string> = {
  today: "今日のタスク",
  event: "今日の予定",
  routine: "定期タスク",
  deadline: "締め切り",
  someday: "いつかやる",
};

/** 「今日」以外の日を見ているときの見出し */
export const CATEGORY_LABELS_FOR_DAY: Record<Category, string> = {
  today: "タスク",
  event: "予定",
  routine: "定期タスク",
  deadline: "締め切り",
  someday: "いつかやる",
};

export type Task = {
  id: string;
  user_id: string;
  title: string;
  memo: string | null;
  kind: TaskKind;
  weekdays: number[];
  do_date: Ymd | null;
  due_date: Ymd | null;
  due_time: string | null; // "HH:MM:SS"
  done: boolean;
  done_at: string | null;
  created_at: string;
};

export type RoutineLog = {
  id: string;
  task_id: string;
  user_id: string;
  done_on: Ymd;
};

export type ScheduleEvent = {
  id: string;
  user_id: string;
  title: string;
  memo: string | null;
  all_day: boolean;
  start_date: Ymd | null;
  end_date: Ymd | null;
  start_at: string | null;
  end_at: string | null;
};

export type Colors = Record<Category, string>;
