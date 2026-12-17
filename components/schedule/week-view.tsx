"use client";

import { cn } from "@/lib/utils";
import { cssVar, OVERDUE_COLOR } from "@/lib/colors";
import { WEEKDAY_LABELS, weekdayOf, isOverdue, type Ymd } from "@/lib/date";
import { selectDay, type ScheduleData } from "@/lib/schedule";
import type { ScheduleEvent, Task } from "@/lib/types";
import { dueTimeText, eventShortTime } from "./format";

function Chip({
  color,
  label,
  title,
  done,
  small,
  onClick,
}: {
  color: string;
  label?: string;
  title: string;
  done?: boolean;
  small?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "note w-full px-1.5 py-1 text-left shadow-none hover:brightness-95",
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
  onEditTask,
  onEditEvent,
}: {
  days: Ymd[];
  data: ScheduleData;
  today: Ymd;
  now: Date;
  onOpenDay: (day: Ymd) => void;
  onEditTask: (task: Task) => void;
  onEditEvent: (event: ScheduleEvent) => void;
}) {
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
              className={cn(
                "flex min-h-[16rem] flex-col rounded-sm bg-card shadow-[var(--note-shadow)]",
                isToday && "border-t-4 border-foreground",
              )}
            >
              <button
                type="button"
                onClick={() => onOpenDay(day)}
                className="flex items-baseline gap-1 border-b border-dashed px-2 py-1.5 text-left hover:bg-foreground/5"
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
              <div className="flex flex-1 flex-col gap-1 p-1.5">
                {s.event.map((e) => (
                  <Chip
                    key={e.id}
                    color={cssVar("event")}
                    label={eventShortTime(e, day)}
                    title={e.title}
                    onClick={() => onEditEvent(e)}
                  />
                ))}
                {[...s.today.active, ...s.today.done].map((t) => (
                  <Chip
                    key={t.id}
                    color={cssVar("today")}
                    title={t.title}
                    done={t.done}
                    onClick={() => onEditTask(t)}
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
