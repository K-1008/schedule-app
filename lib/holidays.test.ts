import { test } from "node:test";
import assert from "node:assert/strict";
import { holidayName } from "./holidays.ts";
import { addDays } from "./date.ts";

test("2026年の祝日（内閣府の一覧と同じ）", () => {
  const want: Record<string, string> = {
    "2026-01-01": "元日",
    "2026-01-12": "成人の日",
    "2026-02-11": "建国記念の日",
    "2026-02-23": "天皇誕生日",
    "2026-03-20": "春分の日",
    "2026-04-29": "昭和の日",
    "2026-05-03": "憲法記念日",
    "2026-05-04": "みどりの日",
    "2026-05-05": "こどもの日",
    "2026-05-06": "振替休日",
    "2026-07-20": "海の日",
    "2026-08-11": "山の日",
    "2026-09-21": "敬老の日",
    "2026-09-22": "国民の休日",
    "2026-09-23": "秋分の日",
    "2026-10-12": "スポーツの日",
    "2026-11-03": "文化の日",
    "2026-11-23": "勤労感謝の日",
  };
  const got: Record<string, string> = {};
  for (let d = "2026-01-01"; d < "2027-01-01"; d = addDays(d, 1)) {
    const name = holidayName(d);
    if (name) got[d] = name;
  }
  assert.deepEqual(got, want);
});

test("振替休日・オリンピックの特例・範囲外", () => {
  assert.equal(holidayName("2025-02-24"), "振替休日"); // 天皇誕生日が日曜
  assert.equal(holidayName("2025-11-24"), "振替休日"); // 勤労感謝の日が日曜
  assert.equal(holidayName("2027-03-21"), "春分の日");
  assert.equal(holidayName("2027-03-22"), "振替休日");
  assert.equal(holidayName("2021-07-23"), "スポーツの日");
  assert.equal(holidayName("2021-08-09"), "振替休日"); // 山の日（8/8）が日曜
  assert.equal(holidayName("2021-10-11"), null); // 特例でこの年の10月は無い
  assert.equal(holidayName("2026-12-27"), null);
  assert.equal(holidayName("2019-01-01"), null);
});
