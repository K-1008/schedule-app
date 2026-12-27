"use client";

import { cn } from "@/lib/utils";
import { cssVar, OVERDUE_COLOR } from "@/lib/colors";
import { WEEKDAY_LABELS, formatMd, isOverdue, type Ymd } from "@/lib/date";
import { selectDay, type ScheduleData } from "@/lib/schedule";
import { holidayName } from "@/lib/holidays";
import { Check, ChevronRight, Plus } from "lucide-react";
import { CATEGORY_LABELS, type Task } from "@/lib/types";
import { MONTH_CATEGORY_CHOICES, type MonthCategory } from "@/lib/settings";
import { deadlineInfo, eventShortTime } from "./format";
import { leavingKey, type DayHandlers } from "./day-view";
import { CheckCircle, ItemRow, Meta } from "./section";

const HEAD = [1, 2, 3, 4, 5, 6, 0];

/** 1マスに出す件数（スマホ / PC）。超えた分は「+N件」にまとめる */
const MAX_MOBILE = 2;
const MAX_PC = 3;

type Item = { key: string; color: string; time: string; title: string; done?: boolean };

const CHOICE_LABELS: Record<MonthCategory, string> = {
  event: "予定",
  deadline: "締め切り",
  today: CATEGORY_LABELS.today,
  routine: CATEGORY_LABELS.routine,
};

/** スマホでは1行に収まるよう短くする */
const SHORT_LABELS: Record<MonthCategory, string> = {
  event: "予定",
  deadline: "締切",
  today: "タスク",
  routine: "定期",
};

/** 月表示に出す区分を選ぶボタン（押すたびに出す／出さないが切り替わる） */
function CategoryToggles({
  selected,
  onToggle,
}: {
  selected: MonthCategory[];
  onToggle: (c: MonthCategory) => void;
}) {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="月表示に出す区分">
      <span className="text-muted-foreground">表示</span>
      {MONTH_CATEGORY_CHOICES.map((c) => {
        const on = selected.includes(c);
        const last = on && selected.length === 1;
        return (
          <button
            key={c}
            type="button"
            aria-pressed={on}
            disabled={last}
            title={last ? "少なくとも1つは表示します" : undefined}
            onClick={() => onToggle(c)}
            className={cn(
              "inline-flex h-8 items-center gap-1 rounded-sm px-2 sm:px-2.5",
              on
                ? "note note-ink font-bold disabled:cursor-default"
                : "bg-background/70 text-muted-foreground shadow-[0_0_0_1px_hsl(var(--border))] hover:text-foreground",
            )}
            style={{ "--note-color": cssVar(c) } as React.CSSProperties}
          >
            {on ? (
              <Check className="h-3.5 w-3.5" strokeWidth={3} />
            ) : (
              <span className="h-2 w-2 rounded-full" style={{ background: cssVar(c) }} />
            )}
            <span className="sm:hidden">{SHORT_LABELS[c]}</span>
            <span className="hidden sm:inline">{CHOICE_LABELS[c]}</span>
          </button>
        );
      })}
    </div>
  );
}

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
      <span className={cn("truncate", item.done && "line-through opacity-60")}>{item.title}</span>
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

/** カレンダーの下に出す、選んだ日の中身（予定・締め切り・今日のタスク・定期タスク） */
function DayPanel({
  day,
  data,
  today,
  now,
  leaving,
  handlers,
  onAdd,
  onOpenDay,
}: {
  day: Ymd;
  data: ScheduleData;
  today: Ymd;
  now: Date;
  leaving: Set<string>;
  handlers: DayHandlers;
  onAdd: (day: Ymd) => void;
  onOpenDay: (day: Ymd) => void;
}) {
  const s = selectDay(data, day, today, "due-on-day");
  const holiday = holidayName(day);
  const label = (text: string) => <span className="font-medium">{text}</span>;
  const check = (category: "today" | "routine", t: Task, done: boolean) => (
    <CheckCircle
      checked={done}
      color={cssVar(category)}
      onClick={() => (done ? handlers.onUncomplete(category, t) : handlers.onComplete(category, t))}
      label={done ? `「${t.title}」を未完了に戻す` : `「${t.title}」を完了にする`}
    />
  );
  const rows = [
    ...s.event.map((e) => (
      <ItemRow
        key={`e-${e.id}`}
        title={e.title}
        sub={<Meta parts={[label("予定"), eventShortTime(e, day), e.memo]} />}
        accent={cssVar("event")}
        onEdit={() => handlers.onEditEvent(e)}
      />
    )),
    ...[...s.deadline.active, ...s.deadline.done].map((t) => {
      const info = deadlineInfo(t, today, now);
      return (
        <ItemRow
          key={`d-${t.id}`}
          title={t.title}
          sub={<Meta parts={[label("締め切り"), t.due_time ? `${t.due_time.slice(0, 5)}まで` : null, info.text]} />}
          subClassName={info.overdue ? "font-semibold text-[color:var(--c-overdue)]" : undefined}
          accent={info.overdue ? OVERDUE_COLOR : cssVar("deadline")}
          done={t.done}
          onEdit={() => handlers.onEditTask(t)}
        />
      );
    }),
    ...(["today", "routine"] as const).flatMap((c) =>
      [...s[c].active.map((t) => [t, false] as const), ...s[c].done.map((t) => [t, true] as const)].map(([t, done]) => (
        <ItemRow
          key={`${c}-${t.id}`}
          leaving={leaving.has(leavingKey(c, t.id, day))}
          check={check(c, t, done)}
          title={t.title}
          sub={<Meta parts={[label(c === "today" ? "タスク" : "定期タスク"), t.memo]} />}
          accent={cssVar(c)}
          done={done}
          onEdit={() => handlers.onEditTask(t)}
        />
      )),
    ),
  ];
  return (
    <section className="sheet mt-4" aria-label={`${formatMd(day)}の予定とタスク`}>
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 pb-1 pt-3">
        <h2 className="text-[1.05rem] font-bold">
          {formatMd(day)}
          {day === today && (
            <span className="ml-2 rounded-sm bg-foreground px-1.5 py-0.5 align-middle text-xs font-bold text-background">今日</span>
          )}
        </h2>
        {holiday && <span className="text-sm font-medium text-[color:var(--holiday)]">{holiday}</span>}
        <span className="ml-auto flex items-center">
          <button
            type="button"
            onClick={() => onAdd(day)}
            className="inline-flex h-11 items-center gap-1 rounded px-2 text-sm font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground md:h-9"
            aria-label={`${formatMd(day)}に追加`}
          >
            <Plus className="h-4 w-4" />
            追加
          </button>
          <button
            type="button"
            onClick={() => onOpenDay(day)}
            className="inline-flex h-11 items-center gap-0.5 rounded px-2 text-sm font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground md:h-9"
          >
            この日を開く
            <ChevronRight className="h-4 w-4" />
          </button>
        </span>
      </header>
      {rows.length === 0 ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">予定やタスクはありません</p>
      ) : (
        <ul className="note-rule px-1 pb-1">{rows}</ul>
      )}
    </section>
  );
}

export function MonthView({
  weeks,
  month,
  data,
  today,
  now,
  categories,
  onToggleCategory,
  selected,
  onSelect,
  onOpenDay,
  onAdd,
  leaving,
  handlers,
}: {
  weeks: Ymd[][];
  month: Ymd; // その月の任意の日
  data: ScheduleData;
  today: Ymd;
  now: Date;
  categories: MonthCategory[];
  onToggleCategory: (c: MonthCategory) => void;
  /** 選んでいる日（カレンダーの下に中身を出す） */
  selected: Ymd;
  onSelect: (day: Ymd) => void;
  onOpenDay: (day: Ymd) => void;
  /** その日に追加（編集画面を開く） */
  onAdd: (day: Ymd) => void;
  leaving: Set<string>;
  handlers: DayHandlers;
}) {
  const ym = month.slice(0, 7);
  const shows = (c: MonthCategory) => categories.includes(c);
  return (
    <div>
      <CategoryToggles selected={categories} onToggle={onToggleCategory} />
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
            // 予定 → 締め切り → 今日のタスク → 定期タスク の順に、選んだ区分だけ並べる
            const items: Item[] = [
              ...(shows("event") ? s.event : []).map((e) => ({
                key: `e-${e.id}`,
                color: cssVar("event"),
                time: eventShortTime(e, day),
                title: e.title,
              })),
              ...(shows("deadline") ? s.deadline.active : []).map((t) => ({
                key: `d-${t.id}`,
                color: isOverdue(t.due_date!, t.due_time, now) ? OVERDUE_COLOR : cssVar("deadline"),
                time: t.due_time ? `〆${t.due_time.slice(0, 5)}` : "〆",
                title: t.title,
              })),
              ...(shows("today") ? [...s.today.active, ...s.today.done] : []).map((t) => ({
                key: `t-${t.id}`,
                color: cssVar("today"),
                time: "",
                title: t.title,
                done: t.done,
              })),
              ...(shows("routine") ? [...s.routine.active, ...s.routine.done] : []).map((t) => ({
                key: `r-${t.id}`,
                color: cssVar("routine"),
                time: "",
                title: t.title,
                done: s.routine.done.includes(t),
              })),
            ];
            const inMonth = day.slice(0, 7) === ym;
            const isToday = day === today;
            const isSelected = day === selected;
            const holiday = holidayName(day);
            return (
              <div key={day} className={cn("group relative min-w-0 border-b border-r", i % 7 === 6 && "border-r-0")}>
              <button
                type="button"
                onClick={() => onSelect(day)}
                aria-pressed={isSelected}
                className={cn(
                  "flex h-full min-h-[4.75rem] w-full min-w-0 flex-col items-start gap-[3px] p-1 text-left hover:bg-foreground/[0.04] sm:min-h-[7.5rem] sm:p-1.5",
                  !inMonth && "bg-foreground/[0.03] text-muted-foreground",
                  isSelected && "bg-foreground/[0.06] shadow-[inset_0_0_0_2px_hsl(var(--foreground)/0.7)]",
                )}
                aria-label={`${day}${holiday ? `（${holiday}）` : ""}を選ぶ（${items.length}件）`}
              >
                <span className="mb-0.5 flex w-full min-w-0 items-center gap-1">
                  <span
                    className={cn(
                      "grid h-6 min-w-6 shrink-0 place-items-center rounded-sm px-1 text-sm font-medium tabular-nums",
                      holiday && "text-[color:var(--holiday)]",
                      isToday && "bg-foreground font-bold text-background",
                    )}
                  >
                    {Number(day.slice(8))}
                  </span>
                  {holiday && (
                    <span className="hidden truncate text-[11px] leading-tight text-[color:var(--holiday)] sm:inline">
                      {holiday}
                    </span>
                  )}
                </span>
                {items.slice(0, MAX_PC).map((item, idx) => (
                  <MonthItem key={item.key} item={item} index={idx} />
                ))}
                <More count={items.length} max={MAX_MOBILE} className="sm:hidden" />
                <More count={items.length} max={MAX_PC} className="hidden sm:inline" />
              </button>
              <button
                type="button"
                onClick={() => onAdd(day)}
                className="absolute right-1 top-1 hidden h-7 w-7 place-items-center rounded-sm text-muted-foreground opacity-0 hover:bg-foreground/10 hover:text-foreground focus-visible:opacity-100 group-hover:opacity-100 md:grid"
                aria-label={`${day}に追加`}
                title="この日に追加"
              >
                <Plus className="h-4 w-4" />
              </button>
              </div>
            );
          })}
        </div>
      </div>
      <DayPanel
        day={selected}
        data={data}
        today={today}
        now={now}
        leaving={leaving}
        handlers={handlers}
        onAdd={onAdd}
        onOpenDay={onOpenDay}
      />
    </div>
  );
}
