"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { cssVar } from "@/lib/colors";
import { addDays, jstToIso, toJst, WEEKDAY_LABELS, type Ymd } from "@/lib/date";
import type { EventInput, TaskInput } from "@/lib/data";
import { CATEGORIES, type Category, type ScheduleEvent, type Task } from "@/lib/types";

export type EditTarget =
  | { mode: "create"; category: Category; defaultDate: Ymd }
  | { mode: "edit-task"; task: Task }
  | { mode: "edit-event"; event: ScheduleEvent };

const TYPE_LABELS: Record<Category, string> = {
  today: "タスク",
  event: "予定",
  routine: "定期タスク",
  deadline: "締め切り",
  someday: "いつかやる",
};

const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const inputCls =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring";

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
  if (e.all_day) {
    return {
      ...base,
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
}: {
  target: EditTarget;
  today: Ymd;
  now: Date;
  onClose: () => void;
  onSaveTask: (input: TaskInput, id?: string) => Promise<void>;
  onSaveEvent: (input: EventInput, id?: string) => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [f, setF] = useState<FormState>(() => initialState(target, today, now));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<FormState>) => setF((s) => ({ ...s, ...patch }));
  const isEdit = target.mode !== "create";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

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
        let input: EventInput;
        if (f.allDay) {
          if (f.endDate < f.startDate) throw new Error("終了日は開始日以降にしてください");
          input = { title, memo, all_day: true, start_date: f.startDate, end_date: f.endDate, start_at: null, end_at: null };
        } else {
          if (!f.startTime || !f.endTime) throw new Error("時刻を入力してください");
          const startAt = jstToIso(f.startDate, f.startTime);
          const endAt = jstToIso(f.endDate, f.endTime);
          if (endAt < startAt) throw new Error("終了は開始より後にしてください");
          input = { title, memo, all_day: false, start_date: null, end_date: null, start_at: startAt, end_at: endAt };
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
    if (!window.confirm(`「${f.title}」を削除しますか？`)) return;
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
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <form
        onSubmit={submit}
        className="max-h-[92svh] w-full overflow-y-auto rounded-t-2xl bg-background p-4 shadow-xl md:max-w-lg md:rounded-2xl"
        style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "編集" : "追加"}
      >
        <div className="mb-3 flex items-center">
          <h2 className="text-lg font-semibold">{isEdit ? "編集" : "追加"}</h2>
          <button type="button" onClick={onClose} className="ml-auto rounded-md p-2 hover:bg-foreground/5" aria-label="閉じる">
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
                  "h-9 rounded-full border px-3 text-sm",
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
              autoFocus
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
                      "h-10 w-10 rounded-full border text-sm",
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
                  <button key={p.label} type="button" onClick={() => set({ weekdays: p.v })} className="rounded border px-2 py-1 hover:bg-foreground/5">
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
                <input type="checkbox" className="h-4 w-4" checked={f.dueAllDay} onChange={(e) => set({ dueAllDay: e.target.checked })} />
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
                <input
                  type="checkbox"
                  className="h-4 w-4"
                  checked={f.allDay}
                  onChange={(e) => {
                    const allDay = e.target.checked;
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
            </div>
          )}

          <label className="grid gap-1.5 text-sm">
            メモ（任意）
            <textarea
              className="min-h-[4.5rem] w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              value={f.memo}
              onChange={(e) => set({ memo: e.target.value })}
              maxLength={1000}
            />
          </label>

          {error && <p className="text-sm font-medium text-[color:var(--c-overdue)]">{error}</p>}

          <div className="flex items-center gap-2">
            {isEdit && (
              <button type="button" onClick={remove} disabled={busy} className="h-10 rounded-md px-3 text-sm text-[color:var(--c-overdue)] hover:bg-foreground/5">
                削除
              </button>
            )}
            <button type="button" onClick={onClose} className="ml-auto h-10 rounded-md border px-4 text-sm hover:bg-foreground/5">
              キャンセル
            </button>
            <button type="submit" disabled={busy} className="h-10 rounded-md bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-50">
              {busy ? "保存中…" : "保存"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
