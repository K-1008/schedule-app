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
import { isRepeating, occurrenceOn, repeatLabel, selectDay, selectSomeday, weekdaysLabel, type ScheduleData } from "../schedule.ts";
import type { Repeat, ScheduleEvent, Task, TaskKind } from "../types.ts";
import { studyItemUrl, studyOverdueLabel } from "../study.ts";
import { COLOR_CHOICES } from "../colors.ts";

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
  const colorName = e.color ? COLOR_CHOICES.find((c) => c.value === e.color)?.name : undefined;
  const skips = rep && e.repeat_skips?.length ? `、休み: ${e.repeat_skips.map((d) => formatMd(d, false)).join("・")}` : "";
  return `- ${e.title}（${eventWhen(e)}${rep ? `、${rep}` : ""}${skips}${colorName ? `、色: ${colorName}` : ""}）${e.memo ? ` メモ: ${e.memo}` : ""} [id: ${e.id}]`;
}

function deadlineWhen(t: Task, now: Date): string {
  if (!t.due_date) return "";
  const when = `${formatMd(t.due_date)}${t.due_time ? ` ${hm(t.due_time)}` : " 終日"}`;
  return isOverdue(t.due_date, t.due_time, now) ? `${when}、期限切れ` : when;
}

function taskLine(t: Task, extra?: string): string {
  return `- ${t.title}${extra ? `（${extra}）` : ""}${t.memo ? ` メモ: ${t.memo}` : ""} [id: ${t.id}]`;
}

const KIND_NAME: Record<TaskKind, string> = { today: "今日のタスク", routine: "定期タスク", deadline: "締め切り", someday: "いつかやる" };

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
    ...(s.review.length
      ? [
          block(
            `${day === today ? "今日" : "この日"}の復習（復習アプリ。評価は復習アプリで付けるので、ここからは完了にできない）`,
            s.review.map((r) => {
              const extra = [r.tag, studyOverdueLabel(r, today)].filter(Boolean).join("・");
              return `- ${r.title}${extra ? `（${extra}）` : ""} ${studyItemUrl(r.id)}`;
            }),
          ),
        ]
      : []),
    block("予定", s.event.map(eventLine)),
    block("定期タスク", s.routine.active.map((t) => taskLine(t, weekdaysLabel(t.weekdays)))),
    block("締め切り", s.deadline.active.map((t) => taskLine(t, deadlineWhen(t, now)))),
  ];
  const done = [...s.today.done, ...s.routine.done, ...s.deadline.done];
  if (done.length) {
    parts.push(block("この日に完了したもの（uncomplete_task で戻せる）", done.map((t) => taskLine(t, KIND_NAME[t.kind]))));
  }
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
  /** 色の名前（青・緑 など設定画面と同じ）か #rrggbb。空文字か「予定の色」でいつもの色 */
  color?: string;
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
  repeat_skips?: Ymd[];
  color?: string | null;
};

/** 色の指定（名前か #rrggbb）を、予定の color 列の値にする。空・「予定の色」は null（いつもの色） */
export function parseEventColor(v: string): Result<string | null> {
  const t = v.trim();
  if (t === "" || t === "予定の色" || t === "なし") return ok(null);
  const hit = COLOR_CHOICES.find((c) => c.name === t || c.value === t.toLowerCase());
  if (hit) return ok(hit.value);
  return fail(`色は次から選んでください: ${COLOR_CHOICES.map((c) => c.name).join("・")}（空文字でいつもの色）`);
}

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
  if (input.color !== undefined) {
    const color = parseEventColor(input.color);
    if (!color.ok) return color;
    row.color = color.value;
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

export type UpdateEventInput = {
  title?: string;
  /** 空文字でメモを消す */
  memo?: string;
  all_day?: boolean;
  start?: string;
  end?: string;
  repeat?: Repeat;
  repeat_weekdays?: number[];
  /** 空文字で終わりの日を消す（ずっと繰り返す） */
  repeat_until?: string;
  /** 色の名前か #rrggbb。空文字でいつもの色に戻す */
  color?: string;
};

/** 予定の今の日時を、add_event と同じ形（日本時間）の start/end にする */
function currentRange(e: ScheduleEvent): { start: string; end: string } | null {
  if (e.all_day) {
    if (!e.start_date) return null;
    return { start: e.start_date, end: e.end_date ?? e.start_date };
  }
  if (!e.start_at || !e.end_at) return null;
  const s = toJst(e.start_at);
  const t = toJst(e.end_at);
  return { start: `${s.date}T${s.time}`, end: `${t.date}T${t.time}` };
}

/**
 * 予定の変更内容。指定しなかった項目は今のまま。
 * start だけ変えたときは長さ（時間指定は時間、終日は日数）を保つ（アプリのドラッグと同じ）。
 * 繰り返しの予定はすべての回に反映する（1回だけの変更は作らない）。
 */
export function buildEventUpdate(e: ScheduleEvent, input: UpdateEventInput): Result<EventRow> {
  const allDay = input.all_day ?? e.all_day;
  const cur = currentRange(e);
  let start = input.start;
  let end = input.end;
  if (allDay !== e.all_day) {
    // 終日 ⇔ 時間指定を切り替えるときは形が変わるので start が必要
    if (start === undefined) {
      return fail(allDay ? "終日にするときは start（YYYY-MM-DD）も指定してください" : "時間指定にするときは start（YYYY-MM-DDTHH:MM）も指定してください");
    }
  } else if (cur) {
    if (start === undefined) start = cur.start;
    if (end === undefined) {
      if (input.start === undefined) {
        end = cur.end;
      } else if (allDay) {
        // 日数を保つ
        end = isYmd(start) ? addDays(start, diffDays(cur.start, cur.end)) : undefined;
      } else {
        // 時間の長さを保つ
        const s = parseLocal(start);
        const os = parseLocal(cur.start);
        const oe = parseLocal(cur.end);
        if (s && os && oe) {
          const len = Date.parse(jstToIso(oe.date, oe.time)) - Date.parse(jstToIso(os.date, os.time));
          const t = toJst(new Date(Date.parse(jstToIso(s.date, s.time)) + len));
          end = `${t.date}T${t.time}`;
        }
      }
    }
  }
  if (start === undefined) return fail("予定の日時が読めません。start を指定してください");

  const repeat = input.repeat ?? e.repeat ?? "none";
  // 指定がなければ今の値を使う（繰り返しの種類を同じ値で渡したときも、曜日や終わりの日は消さない）
  const sameRepeat = repeat === (e.repeat ?? "none");
  const untilIn = input.repeat_until === "" ? undefined : input.repeat_until ?? e.repeat_until ?? undefined;
  const built = buildEventRow({
    title: input.title ?? e.title,
    memo: input.memo === undefined ? e.memo ?? undefined : input.memo,
    all_day: allDay,
    start,
    end,
    repeat,
    repeat_weekdays: input.repeat_weekdays ?? (sameRepeat ? e.repeat_weekdays : undefined),
    repeat_until: untilIn,
    color: input.color,
  });
  if (!built.ok) return built;
  const row = built.value;
  // 繰り返しの列がまだ無いDB（e.repeat が undefined）では触らない
  if (e.repeat !== undefined) {
    if (repeat === "none") {
      // 繰り返しをやめる（または元から無い）: 繰り返しの列を空にする（アプリの編集画面と同じ）
      row.repeat = "none";
      row.repeat_weekdays = [];
      row.repeat_until = null;
      row.repeat_skips = [];
    } else {
      // 休みにした回は、1回目より前のものを捨てる（アプリの編集画面と同じ）
      const first = row.all_day ? row.start_date! : toJst(row.start_at!).date;
      row.repeat_skips = (e.repeat_skips ?? []).filter((d) => d >= first);
    }
  }
  return ok(row);
}

export type UpdateTaskInput = {
  /** 種類を変える（today / deadline / routine / someday） */
  kind?: TaskKind;
  title?: string;
  /** 空文字でメモを消す */
  memo?: string;
  /** today ならやる日、deadline なら締め切り日 */
  date?: string;
  /** 締め切りの時刻 HH:MM。空文字で終日 */
  time?: string;
  weekdays?: number[];
};

/**
 * タスクの変更内容。指定しなかった項目は今のまま（buildTaskRow と同じ決まりで組み立て直す）。
 * 種類を変えたときは、日付を引き継ぐ（今日のタスクのやる日 ⇔ 締め切り日）。
 */
export function buildTaskUpdate(
  t: Task,
  input: UpdateTaskInput,
  today: Ymd,
): Result<TaskRow & { done?: false; done_at?: null }> {
  const kind = input.kind ?? t.kind;
  // 種類に合わない項目は、黙って捨てずに知らせる
  if (input.date !== undefined && kind !== "today" && kind !== "deadline") {
    return fail(`${KIND_NAME[kind]}には日付を付けられません。日付を決めるなら kind を today か deadline にしてください`);
  }
  if (input.time !== undefined && kind !== "deadline") return fail("時刻を付けられるのは締め切り（deadline）だけです");
  if (input.weekdays !== undefined && kind !== "routine") return fail("曜日を付けられるのは定期タスク（routine）だけです");
  const curDate = t.kind === "deadline" ? t.due_date : t.kind === "today" ? t.do_date : null;
  const curTime = t.kind === "deadline" && t.due_time ? hm(t.due_time) : undefined;
  const row = buildTaskRow(
    {
      kind,
      title: input.title ?? t.title,
      memo: input.memo === undefined ? t.memo ?? undefined : input.memo,
      date: input.date ?? curDate ?? undefined,
      time: input.time === "" ? undefined : input.time ?? curTime,
      weekdays: input.weekdays ?? (t.weekdays?.length ? t.weekdays : undefined),
    },
    today,
  );
  if (!row.ok) return row;
  // 種類を変えたら未完了に戻す（完了のまま定期タスクなどにすると、どの日にも出なくなるため）
  return ok(kind !== t.kind ? { ...row.value, done: false, done_at: null } : row.value);
}

/**
 * 繰り返しの予定の1回だけを休みにする（undo なら休みを取り消す）ときの repeat_skips。
 * date はその回にかかる日（日をまたぐ回は、その回の開始日として記録する。アプリと同じ）。
 */
export function skipChange(e: ScheduleEvent, date: Ymd, undo: boolean): Result<{ repeat_skips: Ymd[]; day: Ymd }> {
  if (!isYmd(date)) return fail(`日付は YYYY-MM-DD で指定してください: ${date}`);
  if (!isRepeating(e)) return fail("繰り返しの予定ではありません。1回だけの予定は update_event か delete_event を使ってください");
  const skips = e.repeat_skips ?? [];
  if (undo) {
    if (!skips.includes(date)) return fail(`${formatMd(date)}は休みになっていません（休みの日: ${skips.join(", ") || "なし"}）`);
    return ok({ repeat_skips: skips.filter((d) => d !== date), day: date });
  }
  const o = occurrenceOn(e, date);
  if (!o) return fail(`${formatMd(date)}にはこの予定の回がありません`);
  const day = o.occurrence ?? date;
  return ok({ repeat_skips: [...skips.filter((d) => d !== day), day].sort(), day });
}
