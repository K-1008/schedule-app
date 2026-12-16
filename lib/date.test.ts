// 実行: npm test（TZ を変えても結果が同じことを確かめる）
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  todayJst,
  jstToIso,
  toJst,
  addDays,
  weekdayOf,
  startOfWeek,
  weekDays,
  monthGrid,
  endOfMonth,
  isOverdue,
  dueSortKey,
} from "./date.ts";

test("深夜0時〜9時（UTCでは前日）でも日本時間の今日になる", () => {
  // 日本時間 12/17 00:30 = UTC 12/16 15:30
  assert.equal(todayJst(new Date("2026-12-16T15:30:00Z")), "2026-12-17");
  // 日本時間 12/17 08:59 = UTC 12/16 23:59
  assert.equal(todayJst(new Date("2026-12-16T23:59:00Z")), "2026-12-17");
  // 日本時間 12/16 23:59 = UTC 12/16 14:59
  assert.equal(todayJst(new Date("2026-12-16T14:59:00Z")), "2026-12-16");
});

test("日本時間 ⇔ ISO の変換", () => {
  assert.equal(jstToIso("2026-12-17", "00:30"), "2026-12-16T15:30:00.000Z");
  assert.deepEqual(toJst("2026-12-16T15:30:00Z"), { date: "2026-12-17", time: "00:30" });
});

test("日付の足し算（月・年またぎ、うるう年）", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
  assert.equal(addDays("2026-03-01", -1), "2026-02-28");
  assert.equal(endOfMonth("2028-02-10"), "2028-02-29");
});

test("曜日と週（月曜始まり）", () => {
  assert.equal(weekdayOf("2026-12-16"), 3); // 水
  assert.equal(startOfWeek("2026-12-16"), "2026-12-14");
  assert.equal(startOfWeek("2026-12-20"), "2026-12-14"); // 日曜は前の月曜へ
  assert.equal(startOfWeek("2026-12-14"), "2026-12-14");
  assert.deepEqual(weekDays("2026-12-16")[6], "2026-12-20");
});

test("月カレンダーは月曜始まりの週単位", () => {
  const grid = monthGrid("2026-12-01");
  assert.equal(grid[0][0], "2026-11-30");
  assert.equal(grid.at(-1)!.at(-1), "2027-01-03");
  assert.ok(grid.every((w) => w.length === 7));
});

test("締め切り: 終日は翌日0時から期限切れ、当日中はまだ", () => {
  // 日本時間 12/16 23:59 → 12/16 締め切り（終日）はまだ
  assert.equal(isOverdue("2026-12-16", null, new Date("2026-12-16T14:59:00Z")), false);
  // 日本時間 12/17 00:00 → 期限切れ
  assert.equal(isOverdue("2026-12-16", null, new Date("2026-12-16T15:00:00Z")), true);
});

test("締め切り: 時刻指定はその時刻を過ぎたら期限切れ", () => {
  // 12/16 18:00 締め切り
  assert.equal(isOverdue("2026-12-16", "18:00:00", new Date("2026-12-16T08:59:00Z")), false);
  assert.equal(isOverdue("2026-12-16", "18:00:00", new Date("2026-12-16T09:01:00Z")), true);
});

test("締め切りの並び順: 同じ日なら時刻順、終日は最後", () => {
  const keys = [
    dueSortKey("2026-12-17", null),
    dueSortKey("2026-12-16", null),
    dueSortKey("2026-12-16", "09:00:00"),
  ].sort();
  assert.deepEqual(keys, ["2026-12-16 09:00", "2026-12-16 99:99", "2026-12-17 99:99"]);
});
