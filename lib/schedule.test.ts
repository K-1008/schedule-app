import { test } from "node:test";
import assert from "node:assert/strict";
import { selectDay, eventOnDay, weekdaysLabel, shiftEvent, type ScheduleData } from "./schedule.ts";
import type { ScheduleEvent, Task } from "./types.ts";

const base = { user_id: "u", memo: null, weekdays: [], do_date: null, due_date: null, due_time: null, done: false, done_at: null, created_at: "2026-12-01T00:00:00Z" };
const task = (p: Partial<Task> & Pick<Task, "id" | "kind">): Task => ({ title: p.id, ...base, ...p });
const ev = (p: Partial<ScheduleEvent> & Pick<ScheduleEvent, "id">): ScheduleEvent => ({
  user_id: "u", title: p.id, memo: null, all_day: false, start_date: null, end_date: null, start_at: null, end_at: null, ...p,
});

const TODAY = "2026-12-16"; // 水曜

test("今日のタスク: 過去の未完了は今日に繰り越し、未来の分は出ない", () => {
  const data: ScheduleData = {
    tasks: [
      task({ id: "old", kind: "today", do_date: "2026-12-14" }),
      task({ id: "now", kind: "today", do_date: TODAY }),
      task({ id: "future", kind: "today", do_date: "2026-12-18" }),
      // 今日の 00:30（JST）に完了 = UTC 前日 15:30
      task({ id: "fin", kind: "today", do_date: TODAY, done: true, done_at: "2026-12-15T15:30:00Z" }),
    ],
    logs: [],
    events: [],
  };
  const s = selectDay(data, TODAY, TODAY);
  assert.deepEqual(s.today.active.map((t) => t.id), ["old", "now"]);
  assert.deepEqual(s.today.done.map((t) => t.id), ["fin"]);
  assert.deepEqual(selectDay(data, "2026-12-18", TODAY).today.active.map((t) => t.id), ["future"]);
  assert.deepEqual(selectDay(data, "2026-12-14", TODAY).today.active, []);
});

test("定期タスク: 指定曜日だけ出て、記録があれば完了済み", () => {
  const data: ScheduleData = {
    tasks: [
      task({ id: "mwf", kind: "routine", weekdays: [1, 3, 5] }),
      task({ id: "sun", kind: "routine", weekdays: [0] }),
    ],
    logs: [{ id: "l", task_id: "mwf", user_id: "u", done_on: TODAY }],
    events: [],
  };
  const s = selectDay(data, TODAY, TODAY);
  assert.deepEqual(s.routine.active, []);
  assert.deepEqual(s.routine.done.map((t) => t.id), ["mwf"]);
  // 金曜は記録がないので未完了として出る
  assert.deepEqual(selectDay(data, "2026-12-18", TODAY).routine.active.map((t) => t.id), ["mwf"]);
  assert.deepEqual(selectDay(data, "2026-12-20", TODAY).routine.active.map((t) => t.id), ["sun"]);
});

test("締め切り: 今日は未完了すべてを近い順、別の日はその日の分だけ", () => {
  const data: ScheduleData = {
    tasks: [
      task({ id: "late", kind: "deadline", due_date: "2026-12-20" }),
      task({ id: "allday", kind: "deadline", due_date: TODAY }),
      task({ id: "morning", kind: "deadline", due_date: TODAY, due_time: "09:00:00" }),
      task({ id: "past", kind: "deadline", due_date: "2026-12-10" }),
    ],
    logs: [],
    events: [],
  };
  assert.deepEqual(
    selectDay(data, TODAY, TODAY).deadline.active.map((t) => t.id),
    ["past", "morning", "allday", "late"],
  );
  assert.deepEqual(selectDay(data, "2026-12-20", TODAY).deadline.active.map((t) => t.id), ["late"]);
});

test("予定: 終日・時間指定・日またぎ", () => {
  const trip = ev({ id: "trip", all_day: true, start_date: "2026-12-15", end_date: "2026-12-17" });
  // JST 12/16 23:00〜12/17 01:00
  const night = ev({ id: "night", start_at: "2026-12-16T14:00:00Z", end_at: "2026-12-16T16:00:00Z" });
  // JST 12/17 00:00 ちょうどに終わる予定は 12/17 には出ない
  const endsMidnight = ev({ id: "mid", start_at: "2026-12-16T13:00:00Z", end_at: "2026-12-16T15:00:00Z" });
  assert.ok(eventOnDay(trip, "2026-12-17"));
  assert.ok(!eventOnDay(trip, "2026-12-18"));
  assert.ok(eventOnDay(night, "2026-12-16") && eventOnDay(night, "2026-12-17"));
  assert.ok(eventOnDay(endsMidnight, "2026-12-16") && !eventOnDay(endsMidnight, "2026-12-17"));
  const s = selectDay({ tasks: [], logs: [], events: [night, trip] }, TODAY, TODAY);
  assert.deepEqual(s.event.map((e) => e.id), ["trip", "night"]);
});

test("曜日の表示", () => {
  assert.equal(weekdaysLabel([0, 1, 2, 3, 4, 5, 6]), "毎日");
  assert.equal(weekdaysLabel([1, 2, 3, 4, 5]), "平日");
  assert.equal(weekdaysLabel([5, 1, 3]), "月・水・金");
  assert.equal(weekdaysLabel([0]), "日");
});

test("いつかやる: 日・週・月の区分には出ず、専用の一覧にだけ出る", async () => {
  const { selectSomeday } = await import("./schedule.ts");
  const data: ScheduleData = {
    tasks: [
      task({ id: "s1", kind: "someday" }),
      task({ id: "s2", kind: "someday", done: true, done_at: "2026-12-16T03:00:00Z" }),
      task({ id: "s3", kind: "someday", done: true, done_at: "2026-12-10T03:00:00Z" }),
    ],
    logs: [],
    events: [],
  };
  const s = selectDay(data, TODAY, TODAY);
  assert.equal(s.today.active.length + s.today.done.length + s.routine.active.length + s.deadline.active.length, 0);
  const sd = selectSomeday(data, TODAY);
  assert.deepEqual(sd.active.map((t) => t.id), ["s1"]);
  assert.deepEqual(sd.done.map((t) => t.id), ["s2"]);
});

test("予定をずらす: 終日は日付、時間指定は時刻と長さを保ったまま", () => {
  const base = { id: "e", user_id: "u", title: "t", memo: null };
  const allDay: ScheduleEvent = { ...base, all_day: true, start_date: "2026-12-30", end_date: "2027-01-01", start_at: null, end_at: null };
  const a = shiftEvent(allDay, 2);
  assert.equal(a.start_date, "2027-01-01");
  assert.equal(a.end_date, "2027-01-03");
  // 日本時間 12/17 23:00〜12/18 01:00 を1日前へ
  const timed: ScheduleEvent = { ...base, all_day: false, start_date: null, end_date: null, start_at: "2026-12-17T14:00:00.000Z", end_at: "2026-12-17T16:00:00.000Z" };
  const t = shiftEvent(timed, -1);
  assert.equal(t.start_at, "2026-12-16T14:00:00.000Z");
  assert.equal(t.end_at, "2026-12-16T16:00:00.000Z");
  assert.ok(eventOnDay(t, "2026-12-16") && eventOnDay(t, "2026-12-17"));
});
