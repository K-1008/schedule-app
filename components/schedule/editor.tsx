"use client";

import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { useConfirm } from "@/components/ui/confirm-dialog";
import { COLOR_CHOICES, cssVar, isEventColor } from "@/lib/colors";
import { addDays, formatMd, jstToIso, toJst, weekdayOf, WEEKDAY_LABELS, type Ymd } from "@/lib/date";
import type { EventInput, TaskInput } from "@/lib/data";
import { CATEGORIES, type Category, type Repeat, type ScheduleEvent, type Task } from "@/lib/types";

const REPEAT_CHOICES: { value: Repeat; label: string }[] = [
  { value: "none", label: "なし" },
  { value: "daily", label: "毎日" },
  { value: "weekly", label: "毎週" },
  { value: "monthly", label: "毎月" },
];

export type EditTarget =
  | { mode: "create"; category: Category; defaultDate: Ymd }
  | { mode: "edit-task"; task: Task }
  /** occurrence: 繰り返しの予定で、押した回の開始日 */
  | { mode: "edit-event"; event: ScheduleEvent; occurrence?: Ymd };

const TYPE_LABELS: Record<Category, string> = {
  today: "タスク",
  event: "予定",
  routine: "定期タスク",
  deadline: "締め切り",
  someday: "いつかやる",
};

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const inputCls =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-ring";

/** 日本時間の「次のちょうどの時刻」 */
function nextHour(now: Date): { date: Ymd; time: string } {
  const j = toJst(new Date(now.getTime() + 60 * 60 * 1000));
  return { date: j.date, time: `${j.time.slice(0, 2)}:00` };
}

function addMinutes(date: Ymd, time: string, minutes: number): { date: Ymd; time: string } {
  return toJst(new Date(new Date(jstToIso(date, time)).getTime() + minutes * 60 * 1000));
}

function minutesBetween(d1: Ymd, t1: string, d2: Ymd, t2: string): number {
  return (new Date(jstToIso(d2, t2)).getTime() - new Date(jstToIso(d1, t1)).getTime()) / 60000;
}

type FormState = {
  category: Category;
  title: string;
  memo: string;
  doDate: Ymd;
  weekdays: number[];
  dueDate: Ymd;
  dueAllDay: boolean;
  dueTime: string;
  allDay: boolean;
  startDate: Ymd;
  startTime: string;
  endDate: Ymd;
  endTime: string;
  repeat: Repeat;
  /** 毎週の曜日。空なら開始日の曜日を使う */
  repeatWeekdays: number[];
  repeatUntil: Ymd | "";
  repeatSkips: Ymd[];
  /** 予定だけの色。null なら「予定」の区分の色 */
  color: string | null;
};

function initialState(target: EditTarget, today: Ymd, now: Date): FormState {
  const base: FormState = {
    category: "today",
    title: "",
    memo: "",
    doDate: today,
    weekdays: [0, 1, 2, 3, 4, 5, 6],
    dueDate: today,
    dueAllDay: true,
    dueTime: "18:00",
    allDay: false,
    startDate: today,
    startTime: "10:00",
    endDate: today,
    endTime: "11:00",
    repeat: "none",
    repeatWeekdays: [],
    repeatUntil: "",
    repeatSkips: [],
    color: null,
  };
  if (target.mode === "create") {
    const d = target.defaultDate < today ? today : target.defaultDate;
    const start = d === today ? nextHour(now) : { date: d, time: "10:00" };
    const end = addMinutes(start.date, start.time, 60);
    return {
      ...base,
      category: target.category,
      doDate: d,
      dueDate: d,
      startDate: start.date,
      startTime: start.time,
      endDate: end.date,
      endTime: end.time,
    };
  }
  if (target.mode === "edit-task") {
    const t = target.task;
    return {
      ...base,
      category: t.kind,
      title: t.title,
      memo: t.memo ?? "",
      doDate: t.do_date ?? today,
      weekdays: t.weekdays.length ? t.weekdays : base.weekdays,
      dueDate: t.due_date ?? today,
      dueAllDay: !t.due_time,
      dueTime: t.due_time ? t.due_time.slice(0, 5) : base.dueTime,
    };
  }
  const e = target.event;
  const rep = {
    repeat: e.repeat ?? "none",
    repeatWeekdays: e.repeat_weekdays ?? [],
    repeatUntil: e.repeat_until ?? "",
    repeatSkips: e.repeat_skips ?? [],
    color: isEventColor(e.color) ? e.color.toLowerCase() : null,
  } as const;
  if (e.all_day) {
    return {
      ...base,
      ...rep,
      category: "event",
      title: e.title,
      memo: e.memo ?? "",
      allDay: true,
      startDate: e.start_date ?? today,
      endDate: e.end_date ?? today,
    };
  }
  const s = toJst(e.start_at!);
  const en = toJst(e.end_at!);
  return {
    ...base,
    ...rep,
    category: "event",
    title: e.title,
    memo: e.memo ?? "",
    allDay: false,
    startDate: s.date,
    startTime: s.time,
    endDate: en.date,
    endTime: en.time,
  };
}

export function Editor({
  target,
  today,
  now,
  onClose,
  onSaveTask,
  onSaveEvent,
  onDelete,
  onSkip,
}: {
  target: EditTarget;
  today: Ymd;
  now: Date;
  onClose: () => void;
  onSaveTask: (input: TaskInput, id?: string) => Promise<void>;
  onSaveEvent: (input: EventInput, id?: string) => Promise<void>;
  onDelete: () => Promise<void>;
  /** 繰り返しの予定の、その回だけを休みにする */
  onSkip: (day: Ymd) => Promise<void>;
}) {
  const [f, setF] = useState<FormState>(() => initialState(target, today, now));
  // 開いたときの中身。これと違えば入力途中とみなし、閉じる前に確かめる
  const [initialJson] = useState(() => JSON.stringify(f));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, confirmDialog] = useConfirm();
  const set = (patch: Partial<FormState>) => setF((s) => ({ ...s, ...patch }));
  const isEdit = target.mode !== "create";

  // 入力途中で閉じそうになったら確かめる（iPhone の下から出る画面は、上の暗い所に指が触れやすい）
  const dirty = JSON.stringify(f) !== initialJson;
  const requestClose = async () => {
    if (busy) return;
    if (dirty && !(await confirm({ title: "入力した内容を破棄して閉じますか？", confirmLabel: "破棄して閉じる", cancelLabel: "編集を続ける", danger: true }))) return;
    onClose();
  };
  const requestCloseRef = useRef(requestClose);
  useEffect(() => {
    requestCloseRef.current = requestClose;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // 既定の動きを止める。止めないと、この Esc で開いた確認ダイアログがそのまま閉じてしまう
      e.preventDefault();
      requestCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // 開いている間は後ろの画面をスクロールさせない
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  // Googleカレンダーと同じく、開始を動かしたら終了も同じだけずらす
  const changeStart = (date: Ymd, time: string) => {
    if (!date) return;
    if (f.allDay) {
      const span = Math.max(0, minutesBetween(f.startDate, "00:00", f.endDate, "00:00") / 1440);
      set({ startDate: date, endDate: addDays(date, span) });
      return;
    }
    if (!time) return set({ startDate: date });
    const duration = Math.max(0, minutesBetween(f.startDate, f.startTime, f.endDate, f.endTime));
    const end = addMinutes(date, time, duration);
    set({ startDate: date, startTime: time, endDate: end.date, endTime: end.time });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const title = f.title.trim();
    if (!title) return setError("タイトルを入力してください");
    const memo = f.memo.trim() || null;

    try {
      setBusy(true);
      if (f.category === "event") {
        const repeating = f.repeat !== "none";
        // 繰り返しの列は、繰り返すときと、すでに列のある予定を直すときだけ送る。
        // 新しく作る繰り返さない予定はDBの初期値に任せる（SQL実行前でも保存できるように）
        const sendRepeat = repeating || (target.mode === "edit-event" && target.event.repeat !== undefined);
        const repeat = {
          repeat: f.repeat,
          repeat_weekdays: f.repeat === "weekly" ? [...f.repeatWeekdays].sort() : [],
          repeat_until: repeating && f.repeatUntil ? f.repeatUntil : null,
          // 1回目より前の休みは意味がないので捨てる
          repeat_skips: repeating ? f.repeatSkips.filter((d) => d >= f.startDate) : [],
        };
        if (repeating && f.repeatUntil && f.repeatUntil < f.startDate) {
          throw new Error("繰り返しの終わりの日は開始日以降にしてください");
        }
        // 次の回と重なるほど長い予定は繰り返せない
        const minutes = f.allDay
          ? (minutesBetween(f.startDate, "00:00", f.endDate, "00:00") + 1440)
          : minutesBetween(f.startDate, f.startTime, f.endDate, f.endTime);
        if (repeating && minutes > (f.repeat === "daily" ? 1440 : 7 * 1440)) {
          throw new Error(
            f.repeat === "daily" ? "毎日繰り返す予定は1日以内の長さにしてください" : "繰り返す予定は7日以内の長さにしてください",
          );
        }
        // 色は、選んだときと、すでに列のある予定を直すときだけ送る（SQL実行前でも色なしなら保存できるように）
        const sendColor = f.color !== null || (target.mode === "edit-event" && target.event.color !== undefined);
        const color = sendColor ? { color: f.color } : {};
        let input: EventInput;
        if (f.allDay) {
          if (f.endDate < f.startDate) throw new Error("終了日は開始日以降にしてください");
          input = { title, memo, all_day: true, start_date: f.startDate, end_date: f.endDate, start_at: null, end_at: null, ...(sendRepeat ? repeat : {}), ...color };
        } else {
          if (!f.startTime || !f.endTime) throw new Error("時刻を入力してください");
          const startAt = jstToIso(f.startDate, f.startTime);
          const endAt = jstToIso(f.endDate, f.endTime);
          if (endAt < startAt) throw new Error("終了は開始より後にしてください");
          input = { title, memo, all_day: false, start_date: null, end_date: null, start_at: startAt, end_at: endAt, ...(sendRepeat ? repeat : {}), ...color };
        }
        await onSaveEvent(input, target.mode === "edit-event" ? target.event.id : undefined);
      } else {
        if (f.category === "routine" && f.weekdays.length === 0) throw new Error("曜日を1つ以上選んでください");
        if (f.category === "deadline" && !f.dueAllDay && !f.dueTime) throw new Error("時刻を入力してください");
        const input: TaskInput = {
          title,
          memo,
          kind: f.category,
          weekdays: f.category === "routine" ? [...f.weekdays].sort() : [],
          do_date: f.category === "today" ? f.doDate : null,
          due_date: f.category === "deadline" ? f.dueDate : null,
          due_time: f.category === "deadline" && !f.dueAllDay ? `${f.dueTime}:00` : null,
        };
        await onSaveTask(input, target.mode === "edit-task" ? target.task.id : undefined);
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    const ok = await confirm({
      title: `「${f.title}」を削除しますか？`,
      message: occurrence ? "繰り返しのすべての回が消えます。" : undefined,
      confirmLabel: "削除する",
      danger: true,
    });
    if (!ok) return;
    try {
      setBusy(true);
      await onDelete();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "削除に失敗しました");
    } finally {
      setBusy(false);
    }
  };

  const skip = async (day: Ymd) => {
    try {
      setBusy(true);
      await onSkip(day);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "保存に失敗しました");
    } finally {
      setBusy(false);
    }
  };

  // 毎週の曜日。まだ選んでいなければ開始日の曜日が入っているものとして見せる
  const repeatDays = f.repeatWeekdays.length ? f.repeatWeekdays : [weekdayOf(f.startDate)];
  const toggleRepeatDay = (d: number) =>
    set({ repeatWeekdays: repeatDays.includes(d) ? repeatDays.filter((x) => x !== d) : [...repeatDays, d] });
  const occurrence = target.mode === "edit-event" && target.event.repeat && target.event.repeat !== "none" ? target.occurrence : undefined;

  const toggleWeekday = (d: number) =>
    set({ weekdays: f.weekdays.includes(d) ? f.weekdays.filter((x) => x !== d) : [...f.weekdays, d] });

  // 編集時は予定⇔タスクの変更はできない（別テーブルのため）
  const typeChoices: Category[] =
    target.mode === "create"
      ? CATEGORIES
      : target.mode === "edit-event"
        ? ["event"]
        : ["today", "routine", "deadline", "someday"];

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 md:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && requestClose()}
    >
      {confirmDialog}
      <form
        onSubmit={submit}
        className="max-h-[92svh] w-full overflow-y-auto rounded-t-lg bg-background p-5 shadow-xl md:max-w-lg md:rounded-md"
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "編集" : "追加"}
      >
        <div className="mb-3 flex items-center">
          <h2 className="text-lg font-semibold">{isEdit ? "編集" : "追加"}</h2>
          <button type="button" onClick={requestClose} className="-mr-2 ml-auto grid h-11 w-11 place-items-center rounded-md hover:bg-foreground/5 md:h-9 md:w-9" aria-label="閉じる">
            <X className="h-5 w-5" />
          </button>
        </div>

        {typeChoices.length > 1 && (
          <div className="mb-4 flex flex-wrap gap-1.5">
            {typeChoices.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => set({ category: c })}
                className={cn(
                  "h-11 rounded-full border px-3.5 text-sm md:h-9",
                  f.category === c ? "font-semibold text-white" : "hover:bg-foreground/5",
                )}
                style={f.category === c ? { background: cssVar(c), borderColor: cssVar(c) } : { borderColor: cssVar(c) }}
              >
                {TYPE_LABELS[c]}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-4">
          <label className="grid gap-1.5 text-sm">
            タイトル
            <input
              className={inputCls}
              value={f.title}
              onChange={(e) => set({ title: e.target.value })}
              maxLength={200}
              autoFocus={!isEdit}
              required
            />
          </label>

          {f.category === "someday" && (
            <p className="text-sm text-muted-foreground">
              日付を決めずに溜めておきます。日・週・月の表示には出ません。決まったら「今日やる」か日付のボタンで移せます。
            </p>
          )}

          {f.category === "today" && (
            <label className="grid gap-1.5 text-sm">
              やる日
              <input type="date" className={inputCls} value={f.doDate} onChange={(e) => e.target.value && set({ doDate: e.target.value })} required />
            </label>
          )}

          {f.category === "routine" && (
            <div className="grid gap-1.5 text-sm">
              <span>曜日</span>
              <div className="flex flex-wrap gap-1.5">
                {WEEK_ORDER.map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => toggleWeekday(d)}
                    aria-pressed={f.weekdays.includes(d)}
                    className={cn(
                      "h-11 w-11 rounded-full border text-sm md:h-10 md:w-10",
                      f.weekdays.includes(d) ? "font-semibold text-white" : "hover:bg-foreground/5",
                    )}
                    style={f.weekdays.includes(d) ? { background: cssVar("routine"), borderColor: cssVar("routine") } : undefined}
                  >
                    {WEEKDAY_LABELS[d]}
                  </button>
                ))}
              </div>
              <div className="flex gap-2 text-xs">
                {[
                  { label: "毎日", v: [0, 1, 2, 3, 4, 5, 6] },
                  { label: "平日", v: [1, 2, 3, 4, 5] },
                  { label: "土日", v: [0, 6] },
                ].map((p) => (
                  <button key={p.label} type="button" onClick={() => set({ weekdays: p.v })} className="h-11 rounded border px-3 hover:bg-foreground/5 md:h-8 md:px-2">
                    {p.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {f.category === "deadline" && (
            <div className="grid gap-1.5 text-sm">
              <span>締め切り</span>
              <label className="flex items-center gap-2">
                <Checkbox className="h-5 w-5" checked={f.dueAllDay} onCheckedChange={(v) => set({ dueAllDay: v === true })} />
                終日（その日の終わりまで）
              </label>
              <div className="flex gap-2">
                <input type="date" className={inputCls} value={f.dueDate} onChange={(e) => e.target.value && set({ dueDate: e.target.value })} required />
                {!f.dueAllDay && (
                  <input type="time" className={cn(inputCls, "w-32")} value={f.dueTime} onChange={(e) => set({ dueTime: e.target.value })} required />
                )}
              </div>
            </div>
          )}

          {f.category === "event" && (
            <div className="grid gap-1.5 text-sm">
              <label className="flex items-center gap-2">
                <Checkbox
                  className="h-5 w-5"
                  checked={f.allDay}
                  onCheckedChange={(v) => {
                    const allDay = v === true;
                    set(allDay ? { allDay, endDate: f.endDate < f.startDate ? f.startDate : f.endDate } : { allDay });
                  }}
                />
                終日
              </label>
              <span className="mt-1">開始</span>
              <div className="flex gap-2">
                <input type="date" className={inputCls} value={f.startDate} onChange={(e) => changeStart(e.target.value, f.startTime)} required />
                {!f.allDay && (
                  <input type="time" className={cn(inputCls, "w-32")} value={f.startTime} onChange={(e) => changeStart(f.startDate, e.target.value)} required />
                )}
              </div>
              <span className="mt-1">終了</span>
              <div className="flex gap-2">
                <input type="date" className={inputCls} value={f.endDate} onChange={(e) => e.target.value && set({ endDate: e.target.value })} required />
                {!f.allDay && (
                  <input type="time" className={cn(inputCls, "w-32")} value={f.endTime} onChange={(e) => set({ endTime: e.target.value })} required />
                )}
              </div>

              <span className="mt-2">色</span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="色">
                {[{ value: null, name: "予定の色" }, ...COLOR_CHOICES].map((c) => {
                  const on = f.color === c.value;
                  const bg = c.value ?? cssVar("event");
                  return (
                    <button
                      key={c.value ?? "default"}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      aria-label={c.value ? c.name : "予定の色（いつもの色）"}
                      title={c.value ? c.name : "予定の色（いつもの色）"}
                      onClick={() => set({ color: c.value })}
                      className={cn(
                        "grid h-9 w-9 place-items-center rounded-full md:h-7 md:w-7",
                        on && "ring-2 ring-foreground ring-offset-2 ring-offset-card",
                      )}
                      style={{ background: bg }}
                    >
                      {c.value === null && <span className="text-[10px] font-bold text-white">既定</span>}
                    </button>
                  );
                })}
              </div>

              <span className="mt-2">繰り返し</span>
              <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="繰り返し">
                {REPEAT_CHOICES.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    role="radio"
                    aria-checked={f.repeat === c.value}
                    onClick={() => set({ repeat: c.value })}
                    className={cn(
                      "h-11 rounded-md border px-3.5 text-sm md:h-9",
                      f.repeat === c.value ? "border-foreground bg-foreground font-semibold text-background" : "hover:bg-foreground/5",
                    )}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
              {f.repeat === "weekly" && (
                <div className="flex flex-wrap gap-1.5" role="group" aria-label="繰り返す曜日">
                  {WEEK_ORDER.map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => toggleRepeatDay(d)}
                      aria-pressed={repeatDays.includes(d)}
                      className={cn(
                        "h-11 w-11 rounded-full border text-sm md:h-10 md:w-10",
                        repeatDays.includes(d) ? "font-semibold text-white" : "hover:bg-foreground/5",
                      )}
                      style={repeatDays.includes(d) ? { background: cssVar("event"), borderColor: cssVar("event") } : undefined}
                    >
                      {WEEKDAY_LABELS[d]}
                    </button>
                  ))}
                </div>
              )}
              {f.repeat === "monthly" && (
                <p className="text-xs text-muted-foreground">
                  毎月{Number(f.startDate.slice(8))}日に繰り返します（その日が無い月は飛ばします）
                </p>
              )}
              {f.repeat !== "none" && (
                <>
                  <p className="text-xs text-muted-foreground">開始の日時が1回目になります。内容や時間を変えると、すべての回に反映されます。</p>
                  <label className="mt-1 grid gap-1.5">
                    終わりの日（空欄ならずっと）
                    <div className="flex gap-2">
                      <input
                        type="date"
                        className={inputCls}
                        value={f.repeatUntil}
                        min={f.startDate}
                        onChange={(e) => set({ repeatUntil: e.target.value })}
                      />
                      {f.repeatUntil && (
                        <button type="button" onClick={() => set({ repeatUntil: "" })} className="h-10 shrink-0 rounded-md border px-3 text-xs hover:bg-foreground/5">
                          消す
                        </button>
                      )}
                    </div>
                  </label>
                  {f.repeatSkips.length > 0 && (
                    <div className="grid gap-1.5">
                      <span>休みにした日</span>
                      <div className="flex flex-wrap gap-1.5">
                        {[...f.repeatSkips].sort().map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => set({ repeatSkips: f.repeatSkips.filter((x) => x !== d) })}
                            className="inline-flex h-11 items-center gap-1 rounded-md border px-3 text-xs hover:bg-foreground/5 md:h-8 md:px-2"
                            aria-label={`${formatMd(d)}の休みを取り消す`}
                          >
                            {formatMd(d)}
                            <X className="h-3.5 w-3.5" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <label className="grid gap-1.5 text-sm">
            メモ（任意）
            <textarea
              className="min-h-[4.5rem] w-full rounded-md border border-input bg-background px-3 py-2 text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              value={f.memo}
              onChange={(e) => set({ memo: e.target.value })}
              maxLength={1000}
            />
          </label>

          {occurrence && (
            <button
              type="button"
              onClick={() => skip(occurrence)}
              disabled={busy}
              className="h-11 rounded-md border px-3 text-sm hover:bg-foreground/5 md:h-10"
            >
              {formatMd(occurrence)}の回だけ休みにする
            </button>
          )}

          {error && <p className="text-sm font-medium text-[color:var(--c-overdue)]">{error}</p>}

          <div className="flex items-center gap-2">
            {isEdit && (
              <button type="button" onClick={remove} disabled={busy} className="h-11 rounded-md px-3 text-sm text-[color:var(--c-overdue)] hover:bg-foreground/5 md:h-10">
                {occurrence ? "すべて削除" : "削除"}
              </button>
            )}
            <button type="button" onClick={requestClose} className="ml-auto h-11 rounded-md border px-4 text-sm hover:bg-foreground/5 md:h-10">
              キャンセル
            </button>
            <button type="submit" disabled={busy} className="h-11 rounded-md bg-foreground px-5 md:h-10 text-sm font-semibold text-background disabled:opacity-50">
              {busy ? "保存中…" : "保存"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
