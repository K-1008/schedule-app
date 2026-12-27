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
  /** 繰り返し。列を足すSQLの実行前は無いので、無ければ none として扱う */
  repeat?: Repeat;
  /** 毎週のときの曜日（0=日〜6=土）。空なら1回目と同じ曜日 */
  repeat_weekdays?: number[];
  /** 最後の日。null ならずっと */
  repeat_until?: Ymd | null;
  /** 休みにした回の開始日 */
  repeat_skips?: Ymd[];
  /** この予定だけの色（'#rrggbb'）。null なら「予定」の区分の色。列を足すSQLの実行前は無い */
  color?: string | null;
  /** 画面用（DBには無い）: 繰り返しの何回目か＝その回の開始日 */
  occurrence?: Ymd;
};

export type Repeat = "none" | "daily" | "weekly" | "monthly";

/** 復習アプリ(study-scheduler)の、復習日が来た問題。lib/study.ts */
export type StudyReview = {
  /** 復習アプリの問題の id(画面を開くのに使う) */
  id: string;
  title: string;
  /** 科目 */
  tag: string | null;
  /** 復習日(復習アプリの区切り=午前4時で数えた日本時間の日付) */
  dueDay: Ymd;
};

export type Colors = Record<Category, string>;
