"use client";

import { useEffect, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { holidayName } from "@/lib/holidays";
import { cssVar, OVERDUE_COLOR, eventColor } from "@/lib/colors";
import { WEEKDAY_LABELS, weekdayOf, isOverdue, type Ymd } from "@/lib/date";
import { isRepeating, selectDay, type ScheduleData } from "@/lib/schedule";
import type { ScheduleEvent, Task } from "@/lib/types";
import { countOverdueStudyReviews, studyItemUrl } from "@/lib/study";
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

  // 開いたときと週を変えたときは、今日（ほかの週なら月曜）の列を左端に出す。
  // スマホは横スクロールで3日分ずつ見るので、今日が週の後ろの方でもすぐ見えるように
  const scroller = useRef<HTMLDivElement>(null);
  const firstDay = days[0];
  const focusIndex = Math.max(0, days.indexOf(today));
  useEffect(() => {
    const el = scroller.current;
    const col = el?.querySelectorAll<HTMLElement>("[data-day]")[focusIndex];
    if (!el || !col) return;
    el.scrollTo({ left: col.offsetLeft - parseFloat(getComputedStyle(el).paddingLeft) });
  }, [firstDay, focusIndex]);

  return (
    // スマホ: 3日分が画面に収まる幅にし、列の切れ目で止まるようにする。PC: 7日を並べる（狭ければ横スクロール）
    <div
      ref={scroller}
      className="relative -mx-3 snap-x snap-mandatory scroll-px-3 overflow-x-auto px-3 pb-2 md:snap-none"
    >
      <div className="grid w-[calc((100%-1.5rem)*7/3+4.5rem)] grid-cols-7 gap-3 pt-1 md:w-auto md:min-w-[56rem]">
        {days.map((day) => {
          const s = selectDay(data, day, today, "due-on-day");
          const wd = weekdayOf(day);
          const isToday = day === today;
          const holiday = holidayName(day);
          // 遅れている復習は数が多くなりがちなので、今日の列に件数だけ出す（押すと日の表示で一覧）
          const overdueReviews = isToday ? countOverdueStudyReviews(data.reviews, today) : 0;
          const empty =
            s.event.length + s.today.active.length + s.today.done.length + s.review.length + overdueReviews +
              s.deadline.active.length + s.deadline.done.length +
              s.routine.active.length + s.routine.done.length === 0;
          return (
            <div
              key={day}
              data-day={day}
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
                "flex min-h-[16rem] snap-start flex-col rounded-sm bg-card shadow-[var(--note-shadow)]",
                isToday && "border-t-4 border-foreground",
                over === day && "outline-dashed outline-2 outline-offset-2 outline-foreground/50",
              )}
            >
              <div className="flex items-stretch border-b border-dashed">
              <button
                type="button"
                onClick={() => onOpenDay(day)}
                className="flex min-w-0 flex-1 items-baseline gap-1 px-2 py-1.5 text-left hover:bg-foreground/5"
                aria-label={`${day}の4区分を開く`}
              >
                <span className={cn("text-xl font-bold tabular-nums", holiday && "text-[color:var(--holiday)]")}>
                  {Number(day.slice(8))}
                </span>
                <span
                  className={cn(
                    "text-xs",
                    holiday
                      ? "text-[color:var(--holiday)]"
                      : wd === 0 ? "text-rose-500 dark:text-rose-400" : wd === 6 ? "text-sky-600 dark:text-sky-400" : "text-muted-foreground",
                  )}
                >
                  {WEEKDAY_LABELS[wd]}
                </span>
                {holiday && (
                  <span className="min-w-0 truncate text-[11px] text-[color:var(--holiday)]">{holiday}</span>
                )}
                {isToday && (
                  <span className="ml-auto whitespace-nowrap rounded-sm bg-foreground px-1 text-[11px] font-bold text-background">今日</span>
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
                    color={eventColor(e)}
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
                {overdueReviews > 0 && (
                  <Chip
                    color={OVERDUE_COLOR}
                    label="復習"
                    title={`遅れ ${overdueReviews}件`}
                    onClick={() => onOpenDay(today)}
                  />
                )}
                {s.review.map((r) => (
                  <Chip
                    key={`review-${r.id}`}
                    color={cssVar("today")}
                    label="復習"
                    title={r.title}
                    onClick={() => window.open(studyItemUrl(r.id), "_blank", "noopener")}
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
