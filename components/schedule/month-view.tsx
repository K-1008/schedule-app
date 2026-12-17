"use client";

import { cn } from "@/lib/utils";
import { cssVar, OVERDUE_COLOR } from "@/lib/colors";
import { WEEKDAY_LABELS, isOverdue, type Ymd } from "@/lib/date";
import { selectDay, type ScheduleData } from "@/lib/schedule";
import { eventShortTime } from "./format";

const HEAD = [1, 2, 3, 4, 5, 6, 0];

/** 1マスに出す件数（スマホ / PC）。超えた分は「+N件」にまとめる */
const MAX_MOBILE = 2;
const MAX_PC = 3;

type Item = { key: string; color: string; time: string; title: string };

function MonthItem({ item, index }: { item: Item; index: number }) {
  return (
    <span
      className={cn(
        "note w-full min-w-0 items-center gap-1 px-1 py-px text-[10px] leading-tight shadow-none sm:text-xs",
        index >= MAX_MOBILE ? "hidden sm:flex" : "flex",
      )}
      style={{ "--note-color": item.color } as React.CSSProperties}
      title={`${item.time} ${item.title}`}
    >
      {item.time && (
        <span className="note-ink hidden shrink-0 font-medium tabular-nums sm:inline">{item.time}</span>
      )}
      <span className="truncate">{item.title}</span>
    </span>
  );
}

function More({ count, max, className }: { count: number; max: number; className: string }) {
  if (count <= max) return null;
  return (
    <span className={cn("px-0.5 text-[10px] text-muted-foreground sm:text-xs", className)}>
      +{count - max}件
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
    <div className="overflow-hidden rounded-sm bg-card shadow-[var(--note-shadow)]">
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
          // 予定 → 締め切りの順に並べる
          const items: Item[] = [
            ...s.event.map((e) => ({
              key: `e-${e.id}`,
              color: cssVar("event"),
              time: e.all_day ? "" : eventShortTime(e, day),
              title: e.title,
            })),
            ...s.deadline.active.map((t) => ({
              key: `d-${t.id}`,
              color: isOverdue(t.due_date!, t.due_time, now) ? OVERDUE_COLOR : cssVar("deadline"),
              time: t.due_time ? `〆${t.due_time.slice(0, 5)}` : "〆",
              title: t.title,
            })),
          ];
          const inMonth = day.slice(0, 7) === ym;
          const isToday = day === today;
          return (
            <button
              key={day}
              type="button"
              onClick={() => onOpenDay(day)}
              className={cn(
                "flex min-h-[5.5rem] min-w-0 flex-col items-start gap-[3px] border-b border-r p-1 text-left hover:bg-foreground/[0.04] sm:min-h-[7.5rem] sm:p-1.5",
                i % 7 === 6 && "border-r-0",
                !inMonth && "bg-foreground/[0.03] text-muted-foreground",
              )}
              aria-label={`${day}の4区分を開く（予定と締め切り ${items.length}件）`}
            >
              <span
                className={cn(
                  "mb-0.5 grid h-6 min-w-6 place-items-center rounded-sm px-1 text-sm font-medium tabular-nums",
                  isToday && "bg-foreground font-bold text-background",
                )}
              >
                {Number(day.slice(8))}
              </span>
              {items.slice(0, MAX_PC).map((item, idx) => (
                <MonthItem key={item.key} item={item} index={idx} />
              ))}
              <More count={items.length} max={MAX_MOBILE} className="sm:hidden" />
              <More count={items.length} max={MAX_PC} className="hidden sm:inline" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
