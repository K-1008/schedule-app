"use client";

import { BookOpen, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { cssVar, OVERDUE_COLOR, eventColor } from "@/lib/colors";
import { formatMd, type Ymd } from "@/lib/date";
import { repeatLabel, weekdaysLabel, type DaySections } from "@/lib/schedule";
import { CATEGORY_LABELS, CATEGORY_LABELS_FOR_DAY, type Category, type ScheduleEvent, type StudyReview, type Task } from "@/lib/types";
import { studyItemUrl, studyOverdueLabel } from "@/lib/study";
import { CheckCircle, ItemRow, Meta, Section } from "./section";
import { deadlineInfo, eventShortTime } from "./format";

export type Layout = "grid" | "columns";

export type DayHandlers = {
  onAdd: (category: Category) => void;
  onEditTask: (task: Task) => void;
  onEditEvent: (event: ScheduleEvent) => void;
  onComplete: (category: Category, task: Task) => void;
  onUncomplete: (category: Category, task: Task) => void;
  /** 今日のタスクを翌日に回す */
  onPostpone: (task: Task) => void;
};

export function leavingKey(category: Category, taskId: string, day: Ymd): string {
  return `${category}:${taskId}:${day}`;
}

/** 復習アプリの復習の行。チェックの代わりに本の印を付け、押すと復習アプリでその問題を開く(評価はそちらで付ける) */
export function ReviewRow({ review: r, today }: { review: StudyReview; today: Ymd }) {
  const overdue = studyOverdueLabel(r, today);
  return (
    <ItemRow
      title={r.title}
      sub={
        <Meta
          parts={[
            "復習アプリ",
            r.tag,
            overdue && (
              <span key="o" className="font-semibold text-[color:var(--c-overdue)]">{overdue}</span>
            ),
          ]}
        />
      }
      accent={overdue ? OVERDUE_COLOR : undefined}
      onEdit={() => window.open(studyItemUrl(r.id), "_blank", "noopener")}
      check={
        <span className="grid h-5 w-5 shrink-0 place-items-center" aria-hidden>
          <BookOpen className="h-4 w-4" style={{ color: cssVar("today") }} />
        </span>
      }
    />
  );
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
          action={
            category === "today" && !done ? (
              <button
                type="button"
                onClick={() => handlers.onPostpone(t)}
                className="-my-3 inline-flex h-11 shrink-0 md:-my-1 md:h-8 items-center gap-0.5 rounded px-1.5 text-xs text-muted-foreground hover:bg-foreground/5 hover:text-foreground focus-visible:opacity-100 md:opacity-0 md:group-hover:opacity-100"
                aria-label={`「${t.title}」を明日に回す`}
                title="翌日に回す"
              >
                明日へ
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            ) : undefined
          }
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

  const reviewRows = (reviews: StudyReview[]) => reviews.map((r) => <ReviewRow key={`review:${r.id}`} review={r} today={today} />);

  const taskSection = (category: "today" | "routine" | "deadline") => {
    const s = sections[category];
    // 今日のタスクの欄には、復習アプリの今日の復習も並べる
    const reviews = category === "today" ? sections.review : [];
    const emptyText =
      category === "deadline" && day === today ? "締め切りはありません" : "まだありません";
    return (
      <Section
        key={category}
        category={category}
        title={labels[category]}
        count={s.active.length + reviews.length}
        onAdd={() => handlers.onAdd(category)}
        className={vis(category)}
        isEmpty={s.active.length === 0 && reviews.length === 0}
        emptyText={emptyText}
        done={taskRows(category, s.done, true)}
        doneCount={s.done.length}
        compact={layout === "columns"}
      >
        {taskRows(category, s.active, false)}
        {reviewRows(reviews)}
      </Section>
    );
  };

  return (
    <div
      className={cn(
        "grid grid-cols-1 gap-4",
        layout === "grid" ? "md:grid-cols-2 md:gap-5" : "md:grid-cols-4 md:gap-4",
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
        compact={layout === "columns"}
      >
        {sections.event.map((e) => (
          <ItemRow
            key={e.id}
            title={e.title}
            sub={
              <Meta
                parts={[
                  eventShortTime(e, day) && (
                    <span key="t" className="font-medium text-foreground/80">{eventShortTime(e, day)}</span>
                  ),
                  repeatLabel(e),
                  e.memo,
                ]}
              />
            }
            onEdit={() => handlers.onEditEvent(e)}
            check={
              <span
                className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ background: eventColor(e) }}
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
