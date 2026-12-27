import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchRange, parseView, viewRange } from "./view.ts";

test("parseView: 知らない値は日", () => {
  assert.equal(parseView("month"), "month");
  assert.equal(parseView("week"), "week");
  assert.equal(parseView(undefined), "day");
  assert.equal(parseView("x"), "day");
});

test("取りに行く期間は表示より前後に1つ広い", () => {
  assert.deepEqual(fetchRange("day", "2026-12-27"), ["2026-12-26", "2026-12-28"]);
  assert.deepEqual(viewRange("week", "2026-12-27"), ["2026-12-21", "2026-12-27"]);
  assert.deepEqual(fetchRange("week", "2026-12-27"), ["2026-12-14", "2027-01-03"]);
  const [mFrom, mTo] = viewRange("month", "2026-12-27");
  const [fFrom, fTo] = fetchRange("month", "2026-12-27");
  assert.ok(fFrom < mFrom && mTo < fTo);
  assert.equal(fFrom, viewRange("month", "2026-11-01")[0]);
  assert.equal(fTo, viewRange("month", "2027-01-01")[1]);
});
