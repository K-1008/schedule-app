"use client";

import { cn } from "@/lib/utils";
import { cssVar, OVERDUE_COLOR } from "@/lib/colors";
import { formatMd, type Ymd } from "@/lib/date";
import { weekdaysLabel, type DaySections } from "@/lib/schedule";
import { CATEGORY_LABELS, CATEGORY_LABELS_FOR_DAY, type Category, type ScheduleEvent, type Task } from "@/lib/types";
import { CheckCircle, ItemRow, Meta, Section } from "./section";
import { deadlineInfo, eventTimeLabel } from "./format";

export type Layout = "grid" | "columns";

export type DayHandlers = {
  onAdd: (category: Category) => void;
  onEditTask: (task: Task) => void;
  onEditEvent: (event: ScheduleEvent) => void;
  onComplete: (category: Category, task: Task) => void;
  onUncomplete: (category: Category, task: Task) => void;
};

export function leavingKey(category: Category, taskId: string, day: Ymd): string {
  return `${category}:${taskId}:${day}`;
}

export function DayView({
  sections,
  day,
  today,
  now,
  layout,
  mobileTab,
  leaving,
  handlers,
}: {
  sections: DaySections;
  day: Ymd;
  today: Ymd;
  now: Date;
  layout: Layout;
  mobileTab: Category;
  leaving: Set<string>;
  handlers: DayHandlers;
}) {
  const labels = day === today ? CATEGORY_LABELS : CATEGORY_LABELS_FOR_DAY;
  // スマホでは選んだタブの区分だけ表示する
  const vis = (c: Category) => (c === mobileTab ? "flex" : "hidden md:flex");

  const taskRows = (category: "today" | "routine" | "deadline", tasks: Task[], done: boolean) =>
    tasks.map((t) => {
      const info = category === "deadline" ? deadlineInfo(t, today, now) : null;
      const color = info?.overdue ? OVERDUE_COLOR : cssVar(category);
      let sub: React.ReactNode = t.memo || null;
      if (category === "today" && t.do_date && t.do_date < day && !done) {
        sub = <Meta parts={[`${formatMd(t.do_date, false)}から繰り越し`, t.memo]} />;
      }
      if (category === "routine") sub = <Meta parts={[weekdaysLabel(t.weekdays), t.memo]} />;
      if (info) sub = info.text;
      return (
        <ItemRow
          key={t.id}
          leaving={leaving.has(leavingKey(category, t.id, day))}
          title={t.title}
          sub={sub}
          subClassName={info?.overdue ? "font-semibold text-[color:var(--c-overdue)]" : undefined}
          accent={info?.overdue ? OVERDUE_COLOR : undefined}
          done={done}
          onEdit={() => handlers.onEditTask(t)}
          check={
            <CheckCircle
              checked={done}
              color={color}
              label={done ? `「${t.title}」を未完了に戻す` : `「${t.title}」を完了にする`}
              onClick={() => (done ? handlers.onUncomplete(category, t) : handlers.onComplete(category, t))}
            />
          }
        />
      );
    });

  const taskSection = (category: "today" | "routine" | "deadline") => {
    const s = sections[category];
    const emptyText =
      category === "deadline" && day === today ? "締め切りはありません" : "まだありません";
    return (
      <Section
        key={category}
        category={category}
        title={labels[category]}
        count={s.active.length}
        onAdd={() => handlers.onAdd(category)}
        className={vis(category)}
        isEmpty={s.active.length === 0}
        emptyText={emptyText}
        done={taskRows(category, s.done, true)}
        doneCount={s.done.length}
      >
        {taskRows(category, s.active, false)}
      </Section>
    );
  };

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4",
        layout === "grid" ? "note-tilt md:grid-cols-2 md:gap-6" : "md:grid-cols-4 md:gap-4",
      )}
    >
      {taskSection("today")}
      <Section
        category="event"
        title={labels.event}
        count={sections.event.length}
        onAdd={() => handlers.onAdd("event")}
        className={vis("event")}
        isEmpty={sections.event.length === 0}
        emptyText="予定はありません"
      >
        {sections.event.map((e) => (
          <ItemRow
            key={e.id}
            title={e.title}
            sub={
              <Meta
                parts={[
                  <span key="t" className="font-medium text-foreground/80">{eventTimeLabel(e, day)}</span>,
                  e.memo,
                ]}
              />
            }
            onEdit={() => handlers.onEditEvent(e)}
            check={
              <span
                className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: cssVar("event") }}
              />
            }
          />
        ))}
      </Section>
      {taskSection("routine")}
      {taskSection("deadline")}
    </div>
  );
}
