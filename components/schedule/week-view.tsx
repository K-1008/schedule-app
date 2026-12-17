"use client";

import { useRef, useState } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { cssVar, OVERDUE_COLOR } from "@/lib/colors";
import { WEEKDAY_LABELS, weekdayOf, isOverdue, type Ymd } from "@/lib/date";
import { isRepeating, selectDay, type ScheduleData } from "@/lib/schedule";
import type { ScheduleEvent, Task } from "@/lib/types";
import { dueTimeText, eventShortTime } from "./format";

function Chip({
  color,
  label,
  title,
  done,
  small,
  onClick,
  onDragStart,
  onDragEnd,
}: {
  color: string;
  label?: string;
  title: string;
  done?: boolean;
  small?: boolean;
  onClick: () => void;
  /** 渡したときだけドラッグで別の日へ動かせる */
  onDragStart?: () => void;
  onDragEnd?: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      draggable={!!onDragStart}
      onDragStart={
        onDragStart &&
        ((e) => {
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", title);
          onDragStart();
        })
      }
      onDragEnd={onDragEnd}
      className={cn(
        "note w-full px-1.5 py-1 text-left shadow-none hover:brightness-95",
        onDragStart && "cursor-grab active:cursor-grabbing",
        small ? "text-[11px]" : "text-xs",
        done && "opacity-50",
      )}
      style={{ "--note-color": color } as React.CSSProperties}
    >
      {label && <span className="mr-1 tabular-nums text-muted-foreground">{label}</span>}
      <span className={cn("break-words", done && "line-through")}>{title}</span>
    </button>
  );
}

export function WeekView({
  days,
  data,
  today,
  now,
  onOpenDay,
  onAdd,
  onEditTask,
  onEditEvent,
  onMoveTask,
  onMoveEvent,
}: {
  days: Ymd[];
  data: ScheduleData;
  today: Ymd;
  now: Date;
  onOpenDay: (day: Ymd) => void;
  /** その日に追加（編集画面を開く） */
  onAdd: (day: Ymd) => void;
  onEditTask: (task: Task) => void;
  onEditEvent: (event: ScheduleEvent) => void;
  /** PCでドラッグして別の日に落としたとき */
  onMoveTask: (task: Task, from: Ymd, to: Ymd) => void;
  onMoveEvent: (event: ScheduleEvent, from: Ymd, to: Ymd) => void;
}) {
  // ドラッグ中の項目と、その上にある日
  const dragging = useRef<{ task?: Task; event?: ScheduleEvent; from: Ymd } | null>(null);
  const [over, setOver] = useState<Ymd | null>(null);
  const endDrag = () => {
    dragging.current = null;
    setOver(null);
  };
  const drop = (to: Ymd) => {
    const d = dragging.current;
    endDrag();
    if (!d || d.from === to) return;
    if (d.task) onMoveTask(d.task, d.from, to);
    if (d.event) onMoveEvent(d.event, d.from, to);
  };

  return (
    <div className="-mx-3 overflow-x-auto px-3 pb-2">
      <div className="grid min-w-[56rem] grid-cols-7 gap-3 pt-1">
        {days.map((day) => {
          const s = selectDay(data, day, today, "due-on-day");
          const wd = weekdayOf(day);
          const isToday = day === today;
          const empty =
            s.event.length + s.today.active.length + s.today.done.length +
              s.deadline.active.length + s.deadline.done.length +
              s.routine.active.length + s.routine.done.length === 0;
          return (
            <div
              key={day}
              onDragOver={(e) => {
                if (!dragging.current) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "move";
                if (over !== day) setOver(day);
              }}
              onDrop={(e) => {
                e.preventDefault();
                drop(day);
              }}
              className={cn(
                "flex min-h-[16rem] flex-col rounded-sm bg-card shadow-[var(--note-shadow)]",
                isToday && "border-t-4 border-foreground",
                over === day && "outline-dashed outline-2 outline-offset-2 outline-foreground/50",
              )}
            >
              <div className="flex items-stretch border-b border-dashed">
              <button
                type="button"
                onClick={() => onOpenDay(day)}
                className="flex flex-1 items-baseline gap-1 px-2 py-1.5 text-left hover:bg-foreground/5"
                aria-label={`${day}の4区分を開く`}
              >
                <span className="text-xl font-bold tabular-nums">{Number(day.slice(8))}</span>
                <span
                  className={cn(
                    "text-xs",
                    wd === 0 ? "text-rose-500" : wd === 6 ? "text-sky-600" : "text-muted-foreground",
                  )}
                >
                  {WEEKDAY_LABELS[wd]}
                </span>
                {isToday && (
                  <span className="ml-auto rounded-sm bg-foreground px-1 text-[11px] font-bold text-background">今日</span>
                )}
              </button>
              <button
                type="button"
                onClick={() => onAdd(day)}
                className="grid w-11 shrink-0 place-items-center text-muted-foreground hover:bg-foreground/5 hover:text-foreground md:w-8"
                aria-label={`${day}に追加`}
                title="この日に追加"
              >
                <Plus className="h-4 w-4" />
              </button>
              </div>
              <div className="flex flex-1 flex-col gap-1 p-1.5">
                {s.event.map((e) => (
                  <Chip
                    key={e.id}
                    color={cssVar("event")}
                    label={eventShortTime(e, day)}
                    title={e.title}
                    onClick={() => onEditEvent(e)}
                    onDragStart={isRepeating(e) ? undefined : () => (dragging.current = { event: e, from: day })}
                    onDragEnd={endDrag}
                  />
                ))}
                {[...s.today.active, ...s.today.done].map((t) => (
                  <Chip
                    key={t.id}
                    color={cssVar("today")}
                    title={t.title}
                    done={t.done}
                    onClick={() => onEditTask(t)}
                    onDragStart={t.done ? undefined : () => (dragging.current = { task: t, from: day })}
                    onDragEnd={endDrag}
                  />
                ))}
                {[...s.deadline.active, ...s.deadline.done].map((t) => {
                  const overdue = !t.done && isOverdue(t.due_date!, t.due_time, now);
                  return (
                    <Chip
                      key={t.id}
                      color={overdue ? OVERDUE_COLOR : cssVar("deadline")}
                      label={`〆${dueTimeText(t)}`}
                      title={t.title}
                      done={t.done}
                      onClick={() => onEditTask(t)}
                      onDragStart={t.done ? undefined : () => (dragging.current = { task: t, from: day })}
                      onDragEnd={endDrag}
                    />
                  );
                })}
                {[...s.routine.active, ...s.routine.done].map((t) => (
                  <Chip
                    key={t.id}
                    small
                    color={cssVar("routine")}
                    title={t.title}
                    done={s.routine.done.includes(t)}
                    onClick={() => onEditTask(t)}
                  />
                ))}
                {empty && <p className="py-2 text-center text-xs text-muted-foreground">—</p>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
