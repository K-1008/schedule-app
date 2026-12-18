"use client";

import { useState } from "react";
import { CalendarDays, ChevronsRight, Sun } from "lucide-react";
import { cn } from "@/lib/utils";
import { cssVar } from "@/lib/colors";
import { addDays, type Ymd } from "@/lib/date";
import type { Split } from "@/lib/schedule";
import type { Task } from "@/lib/types";
import { CheckCircle, Section } from "./section";
import { leavingKey } from "./day-view";

export type ScheduleMode = "do" | "due";

const inputCls =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-base md:text-sm focus:outline-none focus:ring-2 focus:ring-ring";

/** 日付を決めて「いつかやる」から出すための小さな入力欄 */
function SchedulePicker({
  today,
  onDone,
  onCancel,
}: {
  today: Ymd;
  onDone: (mode: ScheduleMode, date: Ymd, time: string | null) => void;
  onCancel: () => void;
}) {
  const [mode, setMode] = useState<ScheduleMode>("do");
  const [date, setDate] = useState<Ymd>(addDays(today, 1));
  const [time, setTime] = useState("");

  return (
    <div className="mt-2 flex flex-col gap-2 rounded-md border bg-background p-2 text-sm">
      <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label="日付の意味">
        {(
          [
            ["do", "この日にやる", "today"],
            ["due", "この日までにやる", "deadline"],
          ] as const
        ).map(([m, label, cat]) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "min-h-10 rounded-md border px-1 py-1 text-xs leading-tight",
              mode === m ? "font-semibold text-white" : "hover:bg-foreground/5",
            )}
            style={mode === m ? { background: cssVar(cat), borderColor: cssVar(cat) } : { borderColor: cssVar(cat) }}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground">
        {mode === "do"
          ? "その日になると「今日のタスク」に出ます"
          : "「締め切り」に入り、期限まで毎日見えます"}
      </p>
      <div className="flex flex-col gap-2">
        <input
          type="date"
          className={inputCls}
          value={date}
          min={today}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          aria-label="日付"
        />
        {mode === "due" && (
          <input
            type="time"
            className={inputCls}
            value={time}
            onChange={(e) => setTime(e.target.value)}
            aria-label="時刻（空なら終日）"
            title="空なら終日"
          />
        )}
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="h-11 rounded-md border px-3 hover:bg-foreground/5 md:h-9">
          やめる
        </button>
        <button
          type="button"
          onClick={() => onDone(mode, date, mode === "due" && time ? time : null)}
          className="h-11 rounded-md bg-foreground px-4 font-semibold text-background md:h-9"
        >
          決定
        </button>
      </div>
    </div>
  );
}

export function SomedayPanel({
  tasks,
  today,
  leaving,
  className,
  onAdd,
  onEdit,
  onComplete,
  onUncomplete,
  onDoToday,
  onSchedule,
  onCollapse,
}: {
  tasks: Split<Task>;
  today: Ymd;
  leaving: Set<string>;
  className?: string;
  onAdd: () => void;
  onEdit: (task: Task) => void;
  onComplete: (task: Task) => void;
  onUncomplete: (task: Task) => void;
  onDoToday: (task: Task) => void;
  onSchedule: (task: Task, mode: ScheduleMode, date: Ymd, time: string | null) => void;
  /** PCで欄を折りたたむ。見出しの行に「≫」を置く（欄の上に1行足すと、ほかの区分と高さがずれるため） */
  onCollapse?: () => void;
}) {
  const [picking, setPicking] = useState<string | null>(null);
  const color = cssVar("someday");

  const row = (t: Task, done: boolean) => (
    <li
      key={t.id}
      className={cn(
        "px-3 py-2.5 transition-all duration-300",
        leaving.has(leavingKey("someday", t.id, today)) && "pointer-events-none -translate-x-2 opacity-0",
      )}
    >
      <div className="flex items-start gap-3">
        <CheckCircle
          checked={done}
          color={color}
          label={done ? `「${t.title}」を未完了に戻す` : `「${t.title}」を完了にする`}
          onClick={() => (done ? onUncomplete(t) : onComplete(t))}
        />
        <button type="button" onClick={() => onEdit(t)} className="-my-1 min-w-0 flex-1 py-1 text-left">
          <div className={cn("break-words text-sm", done && "text-muted-foreground line-through")}>{t.title}</div>
          {t.memo && <div className="mt-0.5 text-xs text-muted-foreground">{t.memo}</div>}
        </button>
        {!done && (
          <div className="flex shrink-0 gap-1">
            <button
              type="button"
              onClick={() => onDoToday(t)}
              className="inline-flex h-11 items-center gap-1 rounded-md border px-2 text-xs hover:bg-foreground/5 md:h-8"
              aria-label={`「${t.title}」を今日やる`}
            >
              <Sun className="h-3.5 w-3.5" />
              今日やる
            </button>
            <button
              type="button"
              onClick={() => setPicking(picking === t.id ? null : t.id)}
              aria-expanded={picking === t.id}
              className="grid h-11 w-11 place-items-center rounded-md border hover:bg-foreground/5 md:h-8 md:w-8"
              aria-label={`「${t.title}」の日付を決める`}
              title="日付を決める"
            >
              <CalendarDays className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
      {!done && picking === t.id && (
        <SchedulePicker
          today={today}
          onCancel={() => setPicking(null)}
          onDone={(mode, date, time) => {
            setPicking(null);
            onSchedule(t, mode, date, time);
          }}
        />
      )}
    </li>
  );

  return (
    <Section
      category="someday"
      title="いつかやる"
      count={tasks.active.length}
      onAdd={onAdd}
      className={className}
      isEmpty={tasks.active.length === 0}
      emptyText="日付の決まっていないタスクはありません"
      done={tasks.done.map((t) => row(t, true))}
      doneCount={tasks.done.length}
      limitRows={false}
      headerExtra={
        onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            className="-my-1 -mr-2 hidden h-9 w-9 shrink-0 place-items-center rounded text-muted-foreground hover:bg-foreground/5 hover:text-foreground md:grid"
            aria-label="いつかやるを折りたたむ"
            title="折りたたむ"
          >
            <ChevronsRight className="h-4 w-4" />
          </button>
        )
      }
    >
      {tasks.active.map((t) => row(t, false))}
    </Section>
  );
}
