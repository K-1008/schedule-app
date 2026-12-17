/**
 * Claude（MCP）用ツールの中身のうち、DBに依存しない部分。
 * 入力のチェックと行の組み立て、一覧の文章化。日付はすべて日本時間。
 */
import {
  addDays,
  diffDays,
  endOfMonth,
  formatMd,
  isOverdue,
  jstToIso,
  startOfMonth,
  startOfWeek,
  toJst,
  type Ymd,
} from "../date.ts";
import { repeatLabel, selectDay, selectSomeday, weekdaysLabel, type ScheduleData } from "../schedule.ts";
import type { Repeat, ScheduleEvent, Task, TaskKind } from "../types.ts";

export type Range = "day" | "week" | "month";

type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const ok = <T>(value: T): Result<T> => ({ ok: true, value });
const fail = <T>(error: string): Result<T> => ({ ok: false, error });

/** 実在する "YYYY-MM-DD" か（2月30日などは不可） */
export function isYmd(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && addDays(s, 0) === s;
}

/** "HH:MM"（24時間） */
export function isHm(s: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
}

/** 表示する日の並び（週は月曜始まり） */
export function rangeDays(range: Range, date: Ymd): Ymd[] {
  const from = range === "day" ? date : range === "week" ? startOfWeek(date) : startOfMonth(date);
  const to = range === "day" ? date : range === "week" ? addDays(from, 6) : endOfMonth(date);
  const days: Ymd[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
  return days;
}

// ---------- 文章化 ----------

function hm(time: string): string {
  return time.slice(0, 5);
}

export function eventWhen(e: ScheduleEvent): string {
  if (e.all_day) {
    if (!e.start_date || !e.end_date) return "終日";
    return e.start_date === e.end_date ? "終日" : `終日 ${formatMd(e.start_date, false)}〜${formatMd(e.end_date, false)}`;
  }
  if (!e.start_at || !e.end_at) return "";
  const s = toJst(e.start_at);
  const t = toJst(e.end_at);
  return s.date === t.date
    ? `${s.time}〜${t.time}`
    : `${formatMd(s.date, false)} ${s.time}〜${formatMd(t.date, false)} ${t.time}`;
}

function eventLine(e: ScheduleEvent): string {
  const rep = repeatLabel(e);
  return `- ${e.title}（${eventWhen(e)}${rep ? `、${rep}` : ""}）${e.memo ? ` メモ: ${e.memo}` : ""} [id: ${e.id}]`;
}

function deadlineWhen(t: Task, now: Date): string {
  if (!t.due_date) return "";
  const when = `${formatMd(t.due_date)}${t.due_time ? ` ${hm(t.due_time)}` : " 終日"}`;
  return isOverdue(t.due_date, t.due_time, now) ? `${when}、期限切れ` : when;
}

function taskLine(t: Task, extra?: string): string {
  return `- ${t.title}${extra ? `（${extra}）` : ""}${t.memo ? ` メモ: ${t.memo}` : ""} [id: ${t.id}]`;
}

function block(title: string, lines: string[]): string {
  return `## ${title}\n${lines.length ? lines.join("\n") : "（なし）"}`;
}

/** 1日分: アプリの「今日」の表示と同じ4区分（今日ならいつかやるも） */
function formatOneDay(data: ScheduleData, day: Ymd, today: Ymd, now: Date): string {
  const s = selectDay(data, day, today);
  const parts = [
    `# ${formatMd(day)}${day === today ? "（今日）" : ""}`,
    block(
      "今日のタスク",
      s.today.active.map((t) => taskLine(t, t.do_date && t.do_date < day ? `${formatMd(t.do_date, false)}から繰り越し` : undefined)),
    ),
    block("予定", s.event.map(eventLine)),
    block("定期タスク", s.routine.active.map((t) => taskLine(t, weekdaysLabel(t.weekdays)))),
    block("締め切り", s.deadline.active.map((t) => taskLine(t, deadlineWhen(t, now)))),
  ];
  const doneCount = s.today.done.length + s.routine.done.length + s.deadline.done.length;
  if (doneCount) parts.push(`（この日に完了したもの: ${doneCount}件）`);
  if (day === today) {
    parts.push(block("いつかやる（日付なし）", selectSomeday(data, today).active.map((t) => taskLine(t))));
  }
  return parts.join("\n\n");
}

/** 週・月: 日ごとの予定・タスク・締め切り。定期タスクは毎日並ぶと長いので最後にまとめる */
function formatManyDays(data: ScheduleData, days: Ymd[], today: Ymd, now: Date): string {
  const parts = [`# ${formatMd(days[0])}〜${formatMd(days[days.length - 1])}`];
  for (const day of days) {
    const s = selectDay(data, day, today, "due-on-day");
    const lines = [
      ...s.event.map(eventLine),
      ...s.today.active.map((t) => taskLine(t, "タスク")),
      ...s.deadline.active.map((t) => taskLine(t, `締め切り ${deadlineWhen(t, now)}`)),
    ];
    if (lines.length) parts.push(`## ${formatMd(day)}${day === today ? "（今日）" : ""}\n${lines.join("\n")}`);
  }
  if (parts.length === 1) parts.push("この期間の予定・タスク・締め切りはありません。");
  const routines = data.tasks.filter((t) => t.kind === "routine");
  if (routines.length) parts.push(block("定期タスク（曜日ごと）", routines.map((t) => taskLine(t, weekdaysLabel(t.weekdays)))));
  return parts.join("\n\n");
}

export function formatSchedule(data: ScheduleData, range: Range, date: Ymd, today: Ymd, now: Date): string {
  const days = rangeDays(range, date);
  return range === "day" ? formatOneDay(data, date, today, now) : formatManyDays(data, days, today, now);
}

// ---------- 追加・変更する行の組み立て ----------

export type AddTaskInput = {
  kind: TaskKind;
  title: string;
  memo?: string;
  date?: string;
  time?: string;
  weekdays?: number[];
};

export type TaskRow = {
  title: string;
  memo: string | null;
  kind: TaskKind;
  weekdays: number[];
  do_date: Ymd | null;
  due_date: Ymd | null;
  due_time: string | null;
};

function cleanTitle(title: string): Result<string> {
  const t = title.trim();
  if (!t) return fail("タイトルが空です");
  if (t.length > 200) return fail("タイトルは200文字までです");
  return ok(t);
}

export function buildTaskRow(input: AddTaskInput, today: Ymd): Result<TaskRow> {
  const title = cleanTitle(input.title);
  if (!title.ok) return fail(title.error);
  if (input.date !== undefined && !isYmd(input.date)) return fail(`日付は YYYY-MM-DD で指定してください: ${input.date}`);
  if (input.time !== undefined && !isHm(input.time)) return fail(`時刻は HH:MM で指定してください: ${input.time}`);
  const row: TaskRow = {
    title: title.value,
    memo: input.memo?.trim() || null,
    kind: input.kind,
    weekdays: [],
    do_date: null,
    due_date: null,
    due_time: null,
  };
  switch (input.kind) {
    case "today":
      row.do_date = input.date ?? today;
      break;
    case "deadline":
      if (!input.date) return fail("締め切りには日付（date）が必要です");
      row.due_date = input.date;
      row.due_time = input.time ? `${input.time}:00` : null;
      break;
    case "routine": {
      const days = [...new Set(input.weekdays ?? [])].sort((a, b) => a - b);
      if (!days.length) return fail("定期タスクには曜日（weekdays: 0=日〜6=土）が必要です");
      if (days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return fail("曜日は 0（日）〜6（土）で指定してください");
      row.weekdays = days;
      break;
    }
    case "someday":
      break;
  }
  return ok(row);
}

export type AddEventInput = {
  title: string;
  memo?: string;
  all_day: boolean;
  /** 終日: "YYYY-MM-DD" / 時間指定: "YYYY-MM-DDTHH:MM"（日本時間） */
  start: string;
  end?: string;
  repeat?: Repeat;
  repeat_weekdays?: number[];
  repeat_until?: string;
};

export type EventRow = {
  title: string;
  memo: string | null;
  all_day: boolean;
  start_date: Ymd | null;
  end_date: Ymd | null;
  start_at: string | null;
  end_at: string | null;
  repeat?: Repeat;
  repeat_weekdays?: number[];
  repeat_until?: Ymd | null;
};

function parseLocal(s: string): { date: Ymd; time: string } | null {
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})$/.exec(s);
  if (!m || !isYmd(m[1]) || !isHm(m[2])) return null;
  return { date: m[1], time: m[2] };
}

const HOUR_MS = 60 * 60 * 1000;

export function buildEventRow(input: AddEventInput): Result<EventRow> {
  const title = cleanTitle(input.title);
  if (!title.ok) return fail(title.error);
  const row: EventRow = {
    title: title.value,
    memo: input.memo?.trim() || null,
    all_day: input.all_day,
    start_date: null,
    end_date: null,
    start_at: null,
    end_at: null,
  };
  let first: Ymd;
  let spanDays: number;
  if (input.all_day) {
    if (!isYmd(input.start)) return fail(`終日の予定の start は YYYY-MM-DD です: ${input.start}`);
    const end = input.end ?? input.start;
    if (!isYmd(end)) return fail(`終日の予定の end は YYYY-MM-DD です: ${end}`);
    if (end < input.start) return fail("終わりの日が始まりの日より前です");
    row.start_date = input.start;
    row.end_date = end;
    first = input.start;
    spanDays = diffDays(input.start, end) + 1;
  } else {
    const s = parseLocal(input.start);
    if (!s) return fail(`時間指定の予定の start は YYYY-MM-DDTHH:MM（日本時間）です: ${input.start}`);
    const startIso = jstToIso(s.date, s.time);
    let endIso: string;
    if (input.end === undefined) {
      endIso = new Date(Date.parse(startIso) + HOUR_MS).toISOString(); // 終わりがなければ1時間
    } else {
      const e = parseLocal(input.end);
      if (!e) return fail(`時間指定の予定の end は YYYY-MM-DDTHH:MM（日本時間）です: ${input.end}`);
      endIso = jstToIso(e.date, e.time);
    }
    if (Date.parse(endIso) < Date.parse(startIso)) return fail("終わりの時刻が始まりより前です");
    row.start_at = startIso;
    row.end_at = endIso;
    first = s.date;
    spanDays = (Date.parse(endIso) - Date.parse(startIso)) / (24 * HOUR_MS);
  }

  const repeat = input.repeat ?? "none";
  if (repeat !== "none") {
    // アプリの編集画面と同じ決まり: 毎日は1日以内、毎週・毎月は7日以内の長さ
    if (spanDays > (repeat === "daily" ? 1 : 7)) {
      return fail(repeat === "daily" ? "毎日の繰り返しは1日以内の予定にしてください" : "繰り返しの予定は7日以内の長さにしてください");
    }
    const days = [...new Set(input.repeat_weekdays ?? [])].sort((a, b) => a - b);
    if (days.some((d) => !Number.isInteger(d) || d < 0 || d > 6)) return fail("曜日は 0（日）〜6（土）で指定してください");
    if (input.repeat_until !== undefined) {
      if (!isYmd(input.repeat_until)) return fail(`repeat_until は YYYY-MM-DD です: ${input.repeat_until}`);
      if (input.repeat_until < first) return fail("繰り返しの終わりの日が1回目より前です");
    }
    row.repeat = repeat;
    row.repeat_weekdays = repeat === "weekly" ? days : [];
    row.repeat_until = input.repeat_until ?? null;
  }
  return ok(row);
}

/** タスクを別の日へ移すときの変更内容 */
export function postponeChange(task: Task, date: Ymd): Result<Partial<TaskRow>> {
  if (!isYmd(date)) return fail(`日付は YYYY-MM-DD で指定してください: ${date}`);
  if (task.done) return fail("完了済みのタスクは移せません");
  switch (task.kind) {
    case "today":
      return ok({ do_date: date });
    case "deadline":
      return ok({ due_date: date });
    case "someday":
      // いつかやる → その日にやる今日のタスクにする（アプリの「この日にやる」と同じ）
      return ok({ kind: "today", do_date: date });
    case "routine":
      return fail("定期タスクは曜日で決まるので、別の日には移せません");
  }
}
