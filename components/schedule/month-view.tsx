"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { cssVar, OVERDUE_COLOR, eventColor } from "@/lib/colors";
import { WEEKDAY_LABELS, formatMd, isOverdue, type Ymd } from "@/lib/date";
import { selectDay, type ScheduleData } from "@/lib/schedule";
import { holidayName } from "@/lib/holidays";
import { countOverdueStudyReviews, selectStudyReviews, studyItemUrl } from "@/lib/study";
import { Check, ChevronRight, Plus, X } from "lucide-react";
import { CATEGORY_LABELS, type Task } from "@/lib/types";
import { MONTH_CATEGORY_CHOICES, type MonthCategory } from "@/lib/settings";
import { deadlineInfo, eventShortTime } from "./format";
import { leavingKey, ReviewRow, type DayHandlers } from "./day-view";
import { CheckCircle, ItemRow, Meta } from "./section";

const HEAD = [1, 2, 3, 4, 5, 6, 0];

/** 1マスに出す件数（スマホ / PC）。超えた分は「+N件」にまとめる。PC は画面の高さに合わせて増減する */
const MAX_MOBILE = 2;
const MAX_PC = 3;

/** PC（md 以上）で、カレンダーが画面の下端に収まるようにマスの高さを決める */
const MIN_ROW_PX = 88; // これより低くはしない（入りきらなければスクロール）
const DAY_LABEL_PX = 30; // 日付の数字の行
const ITEM_PX = 21; // 予定1件（文字の行 + すき間）
const MORE_PX = 18; // 「+N件」の行
const BOTTOM_GAP_PX = 44; // main の下の余白（md:pb-10）ぶん。これでページ全体もスクロールしない

function useFitRows(rows: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState<{ rowPx: number; maxItems: number } | null>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wide = window.matchMedia("(min-width: 768px)");
    const measure = () => {
      if (!wide.matches) return setFit(null);
      // ページの先頭からの位置（スクロールしていても同じ値）
      const top = el.getBoundingClientRect().top + window.scrollY;
      const rowPx = Math.max(MIN_ROW_PX, Math.floor((window.innerHeight - top - BOTTOM_GAP_PX) / rows));
      const maxItems = Math.max(1, Math.floor((rowPx - DAY_LABEL_PX - MORE_PX) / ITEM_PX));
      setFit((prev) => (prev?.rowPx === rowPx && prev.maxItems === maxItems ? prev : { rowPx, maxItems }));
    };
    measure();
    window.addEventListener("resize", measure);
    wide.addEventListener("change", measure);
    return () => {
      window.removeEventListener("resize", measure);
      wide.removeEventListener("change", measure);
    };
  }, [rows]);
  return { ref, fit };
}

type Item = { key: string; color: string; time: string; title: string; done?: boolean; /** PC でこの付箋を押したとき */ open: () => void };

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
export function CategoryToggles({
  selected,
  onToggle,
  className,
}: {
  selected: MonthCategory[];
  onToggle: (c: MonthCategory) => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap items-center gap-2 text-sm", className)} role="group" aria-label="月表示に出す区分">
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
              "inline-flex h-11 items-center gap-1 rounded-sm px-2 sm:px-2.5 md:h-8",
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

function MonthItem({ item, index, maxPc }: { item: Item; index: number; maxPc: number }) {
  return (
    <span
      data-item-key={item.key}
      className={cn(
        "note w-full min-w-0 items-center gap-1 px-1 py-px text-[10px] leading-tight shadow-none sm:text-xs md:hover:brightness-95 md:hover:shadow-[0_0_0_1px_var(--note-color)]",
        index >= MAX_MOBILE ? "hidden sm:flex" : "flex",
        index >= maxPc && "sm:hidden",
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
  className,
  onClose,
}: {
  className?: string;
  /** PC の窓のときだけ: 右上に「×」を出す */
  onClose?: () => void;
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
  // 復習アプリの復習は日の表示と同じく、今日なら遅れている分も出す
  const reviews = selectStudyReviews(data.reviews, day, today, true);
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
        accent={eventColor(e)}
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
    // 今日のタスク → 復習アプリの復習 → 定期タスク（日の表示で今日のタスクの欄に復習を並べるのと同じ順）
    ...(["today", "routine"] as const).flatMap((c) => [
      ...[...s[c].active.map((t) => [t, false] as const), ...s[c].done.map((t) => [t, true] as const)].map(([t, done]) => (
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
      ...(c === "today" ? reviews.map((r) => <ReviewRow key={`review-${r.id}`} review={r} today={today} />) : []),
    ]),
  ];
  return (
    <section className={cn("sheet", className)} aria-label={`${formatMd(day)}の予定とタスク`}>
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
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="-mr-2 grid h-9 w-9 place-items-center rounded text-muted-foreground hover:bg-foreground/5 hover:text-foreground"
              aria-label="閉じる"
              title="閉じる"
            >
              <X className="h-4 w-4" />
            </button>
          )}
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

/**
 * PC: 押した日の横に小さな窓で一覧を出す（カレンダーの大きさは変えない）。
 * 窓の外を押す・Escape・スクロール・画面の大きさが変わったら閉じる。編集画面などのダイアログの中を押しても閉じない
 */
function DayPopover({
  rect,
  onClose,
  children,
}: {
  rect: DOMRect;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  // 中身の高さが変わっても（チェックして行が減るなど）画面からはみ出さないよう、大きさが変わるたびに位置を決め直す
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = () => {
      const gap = 8;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      // 右に置けなければ左へ
      let left = rect.right + gap;
      if (left + w > window.innerWidth - gap) left = rect.left - gap - w;
      left = Math.max(gap, left);
      const top = Math.max(gap, Math.min(rect.top, window.innerHeight - gap - h));
      setPos((p) => (p?.left === left && p.top === top ? p : { left, top }));
    };
    place();
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [rect]);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const inDialog = (t: EventTarget | null) => t instanceof Element && !!t.closest('[role="dialog"], [role="alertdialog"]');
    const onDown = (e: MouseEvent) => {
      if (ref.current?.contains(e.target as Node) || inDialog(e.target)) return;
      // マスを押したときは、そのマスの onClick が開き直す（ここで閉じると開き直しと重なる）
      if (e.target instanceof Element && e.target.closest("[data-month-day]")) return;
      closeRef.current();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !inDialog(e.target) && !document.querySelector('[role="dialog"], [role="alertdialog"]')) {
        closeRef.current();
      }
    };
    const onScroll = (e: Event) => {
      if (ref.current?.contains(e.target as Node)) return;
      closeRef.current();
    };
    const onResize = () => closeRef.current();
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, []);
  return (
    <div
      ref={ref}
      className="fixed z-40 hidden max-h-[min(70vh,32rem)] w-[22rem] overflow-y-auto rounded-sm bg-card shadow-[0_12px_32px_rgb(0_0_0/0.22)] md:block"
      style={pos ? { left: pos.left, top: pos.top } : { left: -9999, top: 0 }}
    >
      {children}
    </div>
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
  const { ref, fit } = useFitRows(weeks.length);
  const maxPc = fit?.maxItems ?? MAX_PC;
  // PC で窓を開いている日と、そのマスの位置
  const [popover, setPopover] = useState<{ day: Ymd; rect: DOMRect } | null>(null);
  // 月を変えたら閉じる
  useEffect(() => setPopover(null), [ym]);
  const panelProps = { data, today, now, leaving, handlers, onAdd, onOpenDay };
  return (
    <div>
      {/* PC は上の年月の行に並べる（dashboard.tsx）。スマホはここに出す */}
      <CategoryToggles selected={categories} onToggle={onToggleCategory} className="mb-3 md:hidden" />
      <div className="overflow-hidden rounded-sm bg-card shadow-[var(--note-shadow)]">
        <div className="grid grid-cols-7 border-b text-center text-xs text-muted-foreground">
          {HEAD.map((wd) => (
            <div
              key={wd}
              className={cn("py-1.5", wd === 0 && "text-rose-500 dark:text-rose-400", wd === 6 && "text-sky-600 dark:text-sky-400")}
            >
              {WEEKDAY_LABELS[wd]}
            </div>
          ))}
        </div>
        <div
          ref={ref}
          className="grid grid-cols-7"
          style={fit ? { gridAutoRows: `${fit.rowPx}px` } : undefined}
        >
          {weeks.flat().map((day, i) => {
            const overdueReviews = day === today ? countOverdueStudyReviews(data.reviews, today) : 0;
            const s = selectDay(data, day, today, "due-on-day");
            // 予定 → 締め切り → 今日のタスク → 定期タスク の順に、選んだ区分だけ並べる
            const items: Item[] = [
              ...(shows("event") ? s.event : []).map((e) => ({
                key: `e-${e.id}`,
                color: eventColor(e),
                time: eventShortTime(e, day),
                title: e.title,
                open: () => handlers.onEditEvent(e),
              })),
              ...(shows("deadline") ? s.deadline.active : []).map((t) => ({
                key: `d-${t.id}`,
                color: isOverdue(t.due_date!, t.due_time, now) ? OVERDUE_COLOR : cssVar("deadline"),
                time: t.due_time ? `〆${t.due_time.slice(0, 5)}` : "〆",
                title: t.title,
                open: () => handlers.onEditTask(t),
              })),
              ...(shows("today") ? [...s.today.active, ...s.today.done] : []).map((t) => ({
                key: `t-${t.id}`,
                color: cssVar("today"),
                time: "",
                title: t.title,
                done: t.done,
                open: () => handlers.onEditTask(t),
              })),
              // 復習アプリの復習は「今日のタスク」の区分として出す。遅れている分は今日のマスに件数だけ
              ...(shows("today") && day === today && overdueReviews > 0
                ? [{ key: "review-overdue", color: OVERDUE_COLOR, time: "復習", title: `遅れ ${overdueReviews}件`, open: () => onOpenDay(today) }]
                : []),
              ...(shows("today") ? s.review : []).map((r) => ({
                key: `review-${r.id}`,
                color: cssVar("today"),
                time: "復習",
                title: r.title,
                open: () => window.open(studyItemUrl(r.id), "_blank", "noopener"),
              })),
              ...(shows("routine") ? [...s.routine.active, ...s.routine.done] : []).map((t) => ({
                key: `r-${t.id}`,
                color: cssVar("routine"),
                time: "",
                title: t.title,
                done: s.routine.done.includes(t),
                open: () => handlers.onEditTask(t),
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
                data-month-day
                // その日を選ぶ。PC は横に小さな窓で一覧を出し（もう一度押すと閉じる）、スマホはカレンダーの下に出す
                onClick={(e) => {
                  const wide = window.matchMedia("(min-width: 768px)").matches;
                  // PC: マスの中の付箋を押したら、その項目をすぐ開く（予定・タスクは編集画面、復習は復習アプリ）
                  const key = wide && e.target instanceof Element ? e.target.closest("[data-item-key]")?.getAttribute("data-item-key") : null;
                  const item = key ? items.find((x) => x.key === key) : undefined;
                  if (item) {
                    setPopover(null);
                    item.open();
                    return;
                  }
                  onSelect(day);
                  if (!wide) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  setPopover((p) => (p?.day === day ? null : { day, rect }));
                }}
                aria-pressed={isSelected}
                className={cn(
                  "flex h-full min-h-[4.75rem] w-full min-w-0 flex-col items-start gap-[3px] overflow-hidden p-1 text-left hover:bg-foreground/[0.04] sm:p-1.5",
                  !fit && "sm:min-h-[7.5rem]",
                  !inMonth && "bg-foreground/[0.03] text-muted-foreground",
                  isSelected && "max-md:bg-foreground/[0.06] max-md:shadow-[inset_0_0_0_2px_hsl(var(--foreground)/0.7)]",
                  popover?.day === day && "md:bg-foreground/[0.06] md:shadow-[inset_0_0_0_2px_hsl(var(--foreground)/0.7)]",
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
                {items.slice(0, Math.max(maxPc, MAX_MOBILE)).map((item, idx) => (
                  <MonthItem key={item.key} item={item} index={idx} maxPc={maxPc} />
                ))}
                <More count={items.length} max={MAX_MOBILE} className="sm:hidden" />
                <More count={items.length} max={maxPc} className="hidden sm:inline" />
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
      <DayPanel day={selected} className="mt-4 md:hidden" {...panelProps} />
      {popover && (
        <DayPopover rect={popover.rect} onClose={() => setPopover(null)}>
          <DayPanel day={popover.day} className="shadow-none" onClose={() => setPopover(null)} {...panelProps} />
        </DayPopover>
      )}
    </div>
  );
}
