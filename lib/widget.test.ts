import { test } from "node:test";
import assert from "node:assert/strict";
import { buildWidgetData, WIDGET_MAX_ITEMS } from "./widget.ts";
import type { ScheduleData } from "./schedule.ts";
import type { Colors, ScheduleEvent, Task } from "./types.ts";

const base = { user_id: "u", memo: null, weekdays: [], do_date: null, due_date: null, due_time: null, done: false, done_at: null, created_at: "2026-12-01T00:00:00Z" };
const task = (p: Partial<Task> & Pick<Task, "id" | "kind">): Task => ({ title: p.id, ...base, ...p });
const ev = (p: Partial<ScheduleEvent> & Pick<ScheduleEvent, "id">): ScheduleEvent => ({
  user_id: "u", title: p.id, memo: null, all_day: false, start_date: null, end_date: null, start_at: null, end_at: null, ...p,
});
const COLORS: Colors = { today: "#8b5cf6", event: "#22c55e", routine: "#f97316", deadline: "#3b82f6", someday: "#64748b" };
const TODAY = "2026-12-16"; // 水曜
const NOW = new Date("2026-12-16T03:00:00Z"); // 日本時間 12:00

test("ウィジェット: 4区分を今日の画面と同じ条件で出す", () => {
  const data: ScheduleData = {
    tasks: [
      task({ id: "old", kind: "today", do_date: "2026-12-14" }),
      task({ id: "now", kind: "today", do_date: TODAY }),
      task({ id: "fin", kind: "today", do_date: TODAY, done: true, done_at: "2026-12-16T01:00:00Z" }),
      task({ id: "wed", kind: "routine", weekdays: [3] }),
      task({ id: "mon", kind: "routine", weekdays: [1] }),
      task({ id: "late", kind: "deadline", due_date: "2026-12-15" }),
      task({ id: "noon", kind: "deadline", due_date: TODAY, due_time: "11:00:00" }),
      task({ id: "eve", kind: "deadline", due_date: TODAY, due_time: "18:00:00" }),
      task({ id: "next", kind: "deadline", due_date: "2026-12-20" }),
      task({ id: "some", kind: "someday" }),
    ],
    logs: [],
    events: [
      ev({ id: "allday", all_day: true, start_date: TODAY, end_date: TODAY }),
      ev({ id: "seminar", start_at: "2026-12-16T01:00:00Z", end_at: "2026-12-16T02:30:00Z" }),
      ev({ id: "night", start_at: "2026-12-16T14:00:00Z", end_at: "2026-12-16T16:00:00Z" }),
      ev({ id: "tomorrow", start_at: "2026-12-17T01:00:00Z", end_at: "2026-12-17T02:00:00Z" }),
    ],
  };
  const w = buildWidgetData(data, COLORS, "#dc2626", TODAY, NOW);
  assert.equal(w.dateLabel, "12月16日(水)");
  const [today, event, routine, deadline] = w.sections;
  assert.deepEqual(today.items, [{ title: "old", sub: "繰り越し" }, { title: "now" }]);
  assert.equal(today.color, COLORS.today);
  assert.deepEqual(event.items, [
    { title: "allday" },
    { title: "seminar", sub: "10:00" },
    { title: "night", sub: "23:00" },
  ]);
  assert.deepEqual(routine.items, [{ title: "wed" }]);
  assert.deepEqual(deadline.items, [
    { title: "late", sub: "12月15日", overdue: true },
    { title: "noon", sub: "今日 11:00", overdue: true },
    { title: "eve", sub: "今日 18:00", overdue: false },
    { title: "next", sub: "12月20日", overdue: false },
  ]);
});

test("ウィジェット: 行数は上限で切り、件数は全体を返す", () => {
  const tasks = Array.from({ length: WIDGET_MAX_ITEMS + 3 }, (_, i) =>
    task({ id: `t${i}`, kind: "today", do_date: TODAY, created_at: `2026-12-01T00:00:${String(i).padStart(2, "0")}Z` }),
  );
  const w = buildWidgetData({ tasks, logs: [], events: [] }, COLORS, "#dc2626", TODAY, NOW);
  assert.equal(w.sections[0].count, WIDGET_MAX_ITEMS + 3);
  assert.equal(w.sections[0].items.length, WIDGET_MAX_ITEMS);
});

test("ウィジェット: 明日の4区分（予定は開始時刻だけ、前の日から続くものは時刻なし）", () => {
  const TOMORROW = "2026-12-17"; // 木曜
  const data: ScheduleData = {
    tasks: [
      task({ id: "now", kind: "today", do_date: TODAY }),
      task({ id: "tmr", kind: "today", do_date: TOMORROW }),
      task({ id: "wed", kind: "routine", weekdays: [3] }),
      task({ id: "thu", kind: "routine", weekdays: [4] }),
      task({ id: "dueToday", kind: "deadline", due_date: TODAY }),
      task({ id: "dueTmr", kind: "deadline", due_date: TOMORROW, due_time: "09:00:00" }),
    ],
    logs: [],
    events: [
      ev({ id: "night", start_at: "2026-12-16T14:00:00Z", end_at: "2026-12-16T16:00:00Z" }), // 23:00〜翌1:00
      ev({ id: "lunch", start_at: "2026-12-17T03:00:00Z", end_at: "2026-12-17T04:00:00Z" }),
      ev({ id: "trip", all_day: true, start_date: TODAY, end_date: TOMORROW }),
    ],
  };
  const w = buildWidgetData(data, COLORS, "#dc2626", TODAY, NOW, TOMORROW);
  assert.equal(w.date, TOMORROW);
  assert.equal(w.relative, "tomorrow");
  const [today, event, routine, deadline] = w.sections;
  assert.equal(today.label, "明日のタスク");
  assert.deepEqual(today.items, [{ title: "tmr" }]);
  assert.equal(event.label, "明日の予定");
  assert.deepEqual(event.items, [{ title: "trip" }, { title: "night" }, { title: "lunch", sub: "12:00" }]);
  assert.deepEqual(routine.items, [{ title: "thu" }]);
  assert.deepEqual(deadline.items, [{ title: "dueTmr", sub: "明日 09:00", overdue: false }]);
});

test("予定だけの色はウィジェットの行に付ける（不正な値は付けない）", () => {
  const ev = (id: string, color: string | null) => ({
    id, user_id: "u", title: id, memo: null, all_day: true, start_date: TODAY, end_date: TODAY, start_at: null, end_at: null, color,
  });
  const w = buildWidgetData({ tasks: [], logs: [], events: [ev("a", "#3b82f6"), ev("b", null), ev("c", "red;x")] }, COLORS, "#dc2626", TODAY, NOW);
  const items = w.sections[1].items;
  assert.deepEqual(items.map((i) => i.color), ["#3b82f6", undefined, undefined]);
});
