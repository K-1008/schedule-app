"use client";

import { cn } from "@/lib/utils";
import { cssVar, OVERDUE_COLOR } from "@/lib/colors";
import { WEEKDAY_LABELS, isOverdue, type Ymd } from "@/lib/date";
import { selectDay, type ScheduleData } from "@/lib/schedule";

const HEAD = [1, 2, 3, 4, 5, 6, 0];

function Dot({ color, count, label }: { color: string; count: number; label: string }) {
  if (count === 0) return null;
  return (
    <span className="inline-flex items-center gap-0.5 text-[11px] tabular-nums" title={`${label} ${count}件`}>
      <span className="h-2 w-2 rounded-full" style={{ background: color }} />
      <span className="hidden sm:inline">{count}</span>
    </span>
  );
}

export function MonthView({
  weeks,
  month,
  data,
  today,
  now,
  onOpenDay,
}: {
  weeks: Ymd[][];
  month: Ymd; // その月の任意の日
  data: ScheduleData;
  today: Ymd;
  now: Date;
  onOpenDay: (day: Ymd) => void;
}) {
  const ym = month.slice(0, 7);
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div className="grid grid-cols-7 border-b text-center text-xs text-muted-foreground">
        {HEAD.map((wd) => (
          <div
            key={wd}
            className={cn("py-1.5", wd === 0 && "text-rose-500", wd === 6 && "text-sky-600")}
          >
            {WEEKDAY_LABELS[wd]}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {weeks.flat().map((day, i) => {
          const s = selectDay(data, day, today, "due-on-day");
          const deadlines = s.deadline.active;
          const anyOverdue = deadlines.some((t) => isOverdue(t.due_date!, t.due_time, now));
          const inMonth = day.slice(0, 7) === ym;
          const isToday = day === today;
          return (
            <button
              key={day}
              type="button"
              onClick={() => onOpenDay(day)}
              className={cn(
                "flex min-h-[4.5rem] flex-col items-start gap-1 border-b border-r p-1.5 text-left hover:bg-foreground/5 sm:min-h-[6rem]",
                i % 7 === 6 && "border-r-0",
                !inMonth && "bg-foreground/[0.03] text-muted-foreground",
              )}
              aria-label={`${day}の4区分を開く`}
            >
              <span
                className={cn(
                  "grid h-6 w-6 place-items-center rounded-full text-sm tabular-nums",
                  isToday && "bg-foreground font-semibold text-background",
                )}
              >
                {Number(day.slice(8))}
              </span>
              <span className="flex flex-wrap gap-x-1.5 gap-y-0.5">
                <Dot color={cssVar("event")} count={s.event.length} label="予定" />
                <Dot
                  color={anyOverdue ? OVERDUE_COLOR : cssVar("deadline")}
                  count={deadlines.length}
                  label="締め切り"
                />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
