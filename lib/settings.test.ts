import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveMonthCategories, toggleMonthCategory } from "./settings.ts";

test("月表示の区分: 列がないときは予定と締め切り、知らない値は捨てて順番をそろえる", () => {
  assert.deepEqual(resolveMonthCategories(undefined), ["event", "deadline"]);
  assert.deepEqual(resolveMonthCategories(null), ["event", "deadline"]);
  assert.deepEqual(resolveMonthCategories(["routine", "someday", "event", "x"]), ["event", "routine"]);
});

test("月表示の区分: 切り替えは決まった順に並び、最後の1つは消さない", () => {
  assert.deepEqual(toggleMonthCategory(["event", "deadline"], "today"), ["event", "deadline", "today"]);
  assert.deepEqual(toggleMonthCategory(["routine"], "event"), ["event", "routine"]);
  assert.deepEqual(toggleMonthCategory(["event", "deadline"], "event"), ["deadline"]);
  assert.deepEqual(toggleMonthCategory(["deadline"], "deadline"), ["deadline"]);
});
