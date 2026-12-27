import { test } from "node:test";
import assert from "node:assert/strict";
import { buildEventRow, buildTaskRow, formatSchedule, isYmd, postponeChange, rangeDays } from "./core.ts";
import type { ScheduleData } from "../schedule.ts";
import type { ScheduleEvent, Task } from "../types.ts";

const TODAY = "2026-12-16"; // 水曜
const NOW = new Date("2026-12-16T03:00:00Z"); // 日本時間 12:00

const base = { user_id: "u", memo: null, weekdays: [], do_date: null, due_date: null, due_time: null, done: false, done_at: null, created_at: "2026-12-01T00:00:00Z" };
const task = (p: Partial<Task> & Pick<Task, "id" | "kind">): Task => ({ title: p.id, ...base, ...p });
const ev = (p: Partial<ScheduleEvent> & Pick<ScheduleEvent, "id">): ScheduleEvent => ({
  user_id: "u", title: p.id, memo: null, all_day: false, start_date: null, end_date: null, start_at: null, end_at: null, ...p,
});

test("日付のチェック: 実在しない日は不可", () => {
  assert.equal(isYmd("2026-12-16"), true);
  assert.equal(isYmd("2026-02-30"), false);
  assert.equal(isYmd("2026-1-5"), false);
});

test("期間: 週は月曜始まり、月は月末まで", () => {
  assert.deepEqual(rangeDays("day", TODAY), [TODAY]);
  const w = rangeDays("week", TODAY);
  assert.equal(w[0], "2026-12-14");
  assert.equal(w.length, 7);
  const m = rangeDays("month", "2026-02-10");
  assert.equal(m[0], "2026-02-01");
  assert.equal(m.at(-1), "2026-02-28");
});

test("タスクの追加: 種類ごとに必要な日付・曜日を入れる", () => {
  const today = buildTaskRow({ kind: "today", title: " 買い物 " }, TODAY);
  assert.ok(today.ok);
  assert.equal(today.value.title, "買い物");
  assert.equal(today.value.do_date, TODAY);

  const dl = buildTaskRow({ kind: "deadline", title: "レポート", date: "2026-12-20", time: "18:00" }, TODAY);
  assert.ok(dl.ok);
  assert.equal(dl.value.due_date, "2026-12-20");
  assert.equal(dl.value.due_time, "18:00:00");

  assert.equal(buildTaskRow({ kind: "deadline", title: "x" }, TODAY).ok, false);
  assert.equal(buildTaskRow({ kind: "routine", title: "x" }, TODAY).ok, false);
  assert.equal(buildTaskRow({ kind: "routine", title: "x", weekdays: [7] }, TODAY).ok, false);
  const r = buildTaskRow({ kind: "routine", title: "ジム", weekdays: [5, 1, 3, 1] }, TODAY);
  assert.ok(r.ok);
  assert.deepEqual(r.value.weekdays, [1, 3, 5]);

  const sd = buildTaskRow({ kind: "someday", title: "本棚" }, TODAY);
  assert.ok(sd.ok);
  assert.equal(sd.value.do_date, null);
  assert.equal(buildTaskRow({ kind: "today", title: "  " }, TODAY).ok, false);
  assert.equal(buildTaskRow({ kind: "today", title: "x", date: "2026-13-01" }, TODAY).ok, false);
});

test("予定の追加: 日本時間で保存し、終わりがなければ1時間", () => {
  const e = buildEventRow({ title: "ゼミ", all_day: false, start: "2026-12-17T10:00" });
  assert.ok(e.ok);
  assert.equal(e.value.start_at, "2026-12-17T01:00:00.000Z");
  assert.equal(e.value.end_at, "2026-12-17T02:00:00.000Z");
  assert.equal(e.value.repeat, undefined);

  const a = buildEventRow({ title: "合宿", all_day: true, start: "2026-12-17", end: "2026-12-19" });
  assert.ok(a.ok);
  assert.equal(a.value.start_date, "2026-12-17");
  assert.equal(a.value.end_date, "2026-12-19");

  assert.equal(buildEventRow({ title: "x", all_day: false, start: "2026-12-17T10:00", end: "2026-12-17T09:00" }).ok, false);
  assert.equal(buildEventRow({ title: "x", all_day: true, start: "2026-12-17T10:00" }).ok, false);

  const w = buildEventRow({ title: "ゼミ", all_day: false, start: "2026-12-14T13:00", end: "2026-12-14T14:30", repeat: "weekly", repeat_weekdays: [1, 4] });
  assert.ok(w.ok);
  assert.equal(w.value.repeat, "weekly");
  assert.deepEqual(w.value.repeat_weekdays, [1, 4]);
  assert.equal(w.value.repeat_until, null);
  // 毎日の繰り返しで2日にまたがる予定は不可
  assert.equal(buildEventRow({ title: "x", all_day: true, start: "2026-12-17", end: "2026-12-18", repeat: "daily" }).ok, false);
});

test("別の日へ移す: 種類ごとに動かす列が違い、定期タスクは移せない", () => {
  assert.deepEqual(postponeChange(task({ id: "a", kind: "today", do_date: TODAY }), "2026-12-17"), { ok: true, value: { do_date: "2026-12-17" } });
  assert.deepEqual(postponeChange(task({ id: "b", kind: "deadline", due_date: TODAY }), "2026-12-18"), { ok: true, value: { due_date: "2026-12-18" } });
  assert.deepEqual(postponeChange(task({ id: "c", kind: "someday" }), "2026-12-18"), { ok: true, value: { kind: "today", do_date: "2026-12-18" } });
  assert.equal(postponeChange(task({ id: "d", kind: "routine", weekdays: [1] }), "2026-12-18").ok, false);
  assert.equal(postponeChange(task({ id: "e", kind: "today", do_date: TODAY, done: true }), "2026-12-18").ok, false);
});

test("一覧の文章: 今日は4区分といつかやる、週は日ごと", () => {
  const data: ScheduleData = {
    tasks: [
      task({ id: "t1", title: "メール返信", kind: "today", do_date: "2026-12-15" }),
      task({ id: "r1", title: "ジム", kind: "routine", weekdays: [1, 3, 5] }),
      task({ id: "d1", title: "奨学金", kind: "deadline", due_date: "2026-12-14" }),
      task({ id: "d2", title: "レポート", kind: "deadline", due_date: "2026-12-18", due_time: "23:59:00" }),
      task({ id: "s1", title: "本棚", kind: "someday" }),
    ],
    logs: [],
    events: [
      ev({ id: "e1", title: "ゼミ", start_at: "2026-12-16T04:00:00Z", end_at: "2026-12-16T05:30:00Z", repeat: "weekly", repeat_weekdays: [3], repeat_skips: [] }),
    ],
  };
  const day = formatSchedule(data, "day", TODAY, TODAY, NOW);
  assert.match(day, /12月16日\(水\)（今日）/);
  assert.match(day, /メール返信（12月15日から繰り越し） \[id: t1\]/);
  assert.match(day, /ゼミ（13:00〜14:30、毎週 水） \[id: e1\]/);
  assert.match(day, /ジム（月・水・金） \[id: r1\]/);
  assert.match(day, /奨学金（12月14日\(月\) 終日、期限切れ）/);
  assert.match(day, /本棚 \[id: s1\]/);

  const week = formatSchedule(data, "week", TODAY, TODAY, NOW);
  assert.match(week, /12月14日\(月\)〜12月20日\(日\)/);
  assert.match(week, /## 12月18日\(金\)\n- レポート（締め切り 12月18日\(金\) 23:59） \[id: d2\]/);
  // 繰り返しの予定は次の週の水曜にも出る
  const next = formatSchedule(data, "week", "2026-12-23", TODAY, NOW);
  assert.match(next, /## 12月23日\(水\)\n- ゼミ/);
  assert.match(week, /定期タスク（曜日ごと）\n- ジム/);
});

test("予定の変更: 時刻だけ変えると長さを保つ。指定しない項目は今のまま", async () => {
  const { buildEventUpdate } = await import("./core.ts");
  // 12/18 14:30〜15:00（日本時間）
  const e = ev({ id: "mensetsu", title: "面接", memo: "本社", start_at: "2026-12-18T05:30:00Z", end_at: "2026-12-18T06:00:00Z", repeat: "none", repeat_weekdays: [], repeat_until: null, repeat_skips: [] });
  const r = buildEventUpdate(e, { start: "2026-12-18T14:00" });
  assert.ok(r.ok);
  assert.equal(r.value.start_at, "2026-12-18T05:00:00.000Z");
  assert.equal(r.value.end_at, "2026-12-18T05:30:00.000Z");
  assert.equal(r.value.title, "面接");
  assert.equal(r.value.memo, "本社");
  assert.equal(r.value.repeat, "none");

  const t = buildEventUpdate(e, { title: "最終面接", memo: "" });
  assert.ok(t.ok);
  assert.equal(t.value.title, "最終面接");
  assert.equal(t.value.memo, null);
  assert.equal(t.value.start_at, e.start_at && new Date(e.start_at).toISOString());

  const bad = buildEventUpdate(e, { end: "2026-12-18T13:00" });
  assert.equal(bad.ok, false);
});

test("予定の変更: 終日⇔時間指定は start が必要。終日の日数を保つ。繰り返しは保ち、休みは1回目より前を捨てる", async () => {
  const { buildEventUpdate } = await import("./core.ts");
  const trip = ev({ id: "trip", all_day: true, start_date: "2026-12-20", end_date: "2026-12-22" });
  assert.equal(buildEventUpdate(trip, { all_day: false }).ok, false);
  const moved = buildEventUpdate(trip, { start: "2026-12-27" });
  assert.ok(moved.ok);
  assert.equal(moved.value.end_date, "2026-12-29");

  const weekly = ev({
    id: "zemi", all_day: false, start_at: "2026-12-02T01:00:00Z", end_at: "2026-12-02T02:00:00Z",
    repeat: "weekly", repeat_weekdays: [3], repeat_until: "2027-01-31", repeat_skips: ["2026-12-09", "2026-12-23"],
  });
  const w = buildEventUpdate(weekly, { start: "2026-12-16T11:00" });
  assert.ok(w.ok);
  assert.equal(w.value.repeat, "weekly");
  assert.deepEqual(w.value.repeat_weekdays, [3]);
  assert.equal(w.value.repeat_until, "2027-01-31");
  assert.deepEqual(w.value.repeat_skips, ["2026-12-23"]);

  const same = buildEventUpdate(weekly, { repeat: "weekly", title: "ゼミ2" });
  assert.ok(same.ok);
  assert.deepEqual(same.value.repeat_weekdays, [3]);
  assert.equal(same.value.repeat_until, "2027-01-31");

  const stop = buildEventUpdate(weekly, { repeat: "none" });
  assert.ok(stop.ok);
  assert.equal(stop.value.repeat, "none");
  assert.deepEqual(stop.value.repeat_skips, []);
  assert.equal(stop.value.repeat_until, null);
});

test("タスクの変更: 指定しない項目は今のまま。種類を変えると日付を引き継ぐ", async () => {
  const { buildTaskUpdate } = await import("./core.ts");
  const dl = task({ id: "d", kind: "deadline", title: "レポート", memo: "3枚", due_date: "2026-12-20", due_time: "18:00:00" });
  const t = buildTaskUpdate(dl, { title: "期末レポート" }, TODAY);
  assert.ok(t.ok);
  assert.equal(t.value.title, "期末レポート");
  assert.equal(t.value.memo, "3枚");
  assert.equal(t.value.due_date, "2026-12-20");
  assert.equal(t.value.due_time, "18:00:00");

  const allDay = buildTaskUpdate(dl, { time: "", memo: "" }, TODAY);
  assert.ok(allDay.ok);
  assert.equal(allDay.value.due_time, null);
  assert.equal(allDay.value.memo, null);

  const toToday = buildTaskUpdate(dl, { kind: "today" }, TODAY);
  assert.ok(toToday.ok);
  assert.equal(toToday.value.kind, "today");
  assert.equal(toToday.value.do_date, "2026-12-20");
  assert.equal(toToday.value.due_date, null);

  const routine = task({ id: "r", kind: "routine", weekdays: [1, 3] });
  const r = buildTaskUpdate(routine, { weekdays: [2] }, TODAY);
  assert.ok(r.ok);
  assert.deepEqual(r.value.weekdays, [2]);
  // 種類に合わない項目は知らせる
  assert.equal(buildTaskUpdate(task({ id: "s", kind: "someday" }), { date: "2026-12-20" }, TODAY).ok, false);
  assert.equal(buildTaskUpdate(task({ id: "t", kind: "today", do_date: TODAY }), { time: "10:00" }, TODAY).ok, false);
  assert.equal(buildTaskUpdate(dl, { weekdays: [1] }, TODAY).ok, false);
  // 完了済みの種類を変えると未完了に戻す
  const doneDl = task({ id: "dd", kind: "deadline", due_date: TODAY, done: true, done_at: "2026-12-16T01:00:00Z" });
  const moved = buildTaskUpdate(doneDl, { kind: "routine", weekdays: [1] }, TODAY);
  assert.ok(moved.ok);
  assert.equal(moved.value.done, false);
  assert.equal(moved.value.done_at, null);
  const same = buildTaskUpdate(doneDl, { title: "x" }, TODAY);
  assert.ok(same.ok);
  assert.equal(same.value.done, undefined);
  // 曜日のない定期タスクにはできない
  assert.equal(buildTaskUpdate(task({ id: "s", kind: "someday" }), { kind: "routine" }, TODAY).ok, false);
});

test("1回だけ休み: その回の開始日を記録し、取り消せる。繰り返さない予定は不可", async () => {
  const { skipChange } = await import("./core.ts");
  const weekly = ev({
    id: "zemi", start_at: "2026-12-02T01:00:00Z", end_at: "2026-12-02T02:00:00Z",
    repeat: "weekly", repeat_weekdays: [3], repeat_until: null, repeat_skips: ["2026-12-09"],
  });
  const s = skipChange(weekly, "2026-12-23", false);
  assert.ok(s.ok);
  assert.deepEqual(s.value.repeat_skips, ["2026-12-09", "2026-12-23"]);
  assert.equal(skipChange(weekly, "2026-12-24", false).ok, false); // 木曜は回がない
  const u = skipChange(weekly, "2026-12-09", true);
  assert.ok(u.ok);
  assert.deepEqual(u.value.repeat_skips, []);
  assert.equal(skipChange(weekly, "2026-12-16", true).ok, false); // 休みになっていない
  assert.equal(skipChange(ev({ id: "once", start_at: "2026-12-16T01:00:00Z", end_at: "2026-12-16T02:00:00Z" }), "2026-12-16", false).ok, false);

  // 日をまたぐ回は、その回の開始日で休みにする
  const night = ev({
    id: "night", start_at: "2026-12-02T14:00:00Z", end_at: "2026-12-02T16:00:00Z", // 水 23:00〜木 1:00
    repeat: "weekly", repeat_weekdays: [3], repeat_until: null, repeat_skips: [],
  });
  const n = skipChange(night, "2026-12-17", false);
  assert.ok(n.ok);
  assert.equal(n.value.day, "2026-12-16");
});

test("一覧の文章: 完了したものを id 付きで出し、休みの回も出す", () => {
  const data: ScheduleData = {
    tasks: [task({ id: "f1", title: "洗濯", kind: "today", do_date: TODAY, done: true, done_at: "2026-12-16T01:00:00Z" })],
    logs: [],
    events: [ev({ id: "z", title: "ゼミ", start_at: "2026-12-02T04:00:00Z", end_at: "2026-12-02T05:00:00Z", repeat: "weekly", repeat_weekdays: [3], repeat_skips: ["2026-12-23"] })],
  };
  const day = formatSchedule(data, "day", TODAY, TODAY, NOW);
  assert.match(day, /この日に完了したもの[^\n]*\n- 洗濯（今日のタスク） \[id: f1\]/);
  assert.match(day, /ゼミ（13:00〜14:00、毎週 水、休み: 12月23日）/);
});

test("予定の色: 名前か #rrggbb、空でいつもの色、赤や知らない色はエラー", async () => {
  const { parseEventColor, buildEventRow } = await import("./core.ts");
  assert.deepEqual(parseEventColor("青"), { ok: true, value: "#3b82f6" });
  assert.deepEqual(parseEventColor("#3B82F6"), { ok: true, value: "#3b82f6" });
  assert.deepEqual(parseEventColor(""), { ok: true, value: null });
  assert.equal(parseEventColor("赤").ok, false);
  assert.equal(parseEventColor("#dc2626").ok, false);
  const row = buildEventRow({ title: "面接", all_day: true, start: "2026-12-28", color: "緑" });
  assert.ok(row.ok && row.value.color === "#22c55e");
  const plain = buildEventRow({ title: "面接", all_day: true, start: "2026-12-28" });
  assert.ok(plain.ok && !("color" in plain.value));
});
