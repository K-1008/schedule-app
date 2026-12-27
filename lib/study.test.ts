import { test } from "node:test";
import assert from "node:assert/strict";
import { countOverdueStudyReviews, selectStudyReviews, studyDayOf, studyDueCutoffIso, studyOverdueLabel } from "./study.ts";

test("復習日は午前4時区切りで数える(復習アプリと同じ)", () => {
  // 日本時間 12/16 03:59 → まだ 12/15 の分
  assert.equal(studyDayOf("2026-12-15T18:59:00Z"), "2026-12-15");
  // 日本時間 12/16 04:00 → 12/16 の分
  assert.equal(studyDayOf("2026-12-15T19:00:00Z"), "2026-12-16");
  // 日本時間 12/16 22:00 → 12/16 の分
  assert.equal(studyDayOf("2026-12-16T13:00:00Z"), "2026-12-16");
});

test("今日の分を取る上限は翌日の午前4時(日本時間)", () => {
  assert.equal(studyDueCutoffIso("2026-12-16"), "2026-12-16T19:00:00.000Z");
});

test("遅れの表示", () => {
  const r = { id: "a", title: "a", tag: null, dueDay: "2026-12-13" };
  assert.equal(studyOverdueLabel(r, "2026-12-16"), "3日遅れ");
  assert.equal(studyOverdueLabel({ ...r, dueDay: "2026-12-16" }, "2026-12-16"), null);
});

test("その日に出す復習: 今日は遅れも含め、先の日はその日の分、過去の日は出さない", () => {
  const today = "2026-12-16";
  const r = (id: string, dueDay: string) => ({ id, title: id, tag: null, dueDay });
  const reviews = [r("late", "2026-12-14"), r("today", "2026-12-16"), r("tomorrow", "2026-12-17"), r("later", "2026-12-20")];
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id);
  assert.deepEqual(ids(selectStudyReviews(reviews, today, today)), ["late", "today"]);
  // 週・月のマスでは今日が復習日のものだけ(遅れは件数で出す)
  assert.deepEqual(ids(selectStudyReviews(reviews, today, today, false)), ["today"]);
  assert.deepEqual(ids(selectStudyReviews(reviews, "2026-12-17", today)), ["tomorrow"]);
  assert.deepEqual(ids(selectStudyReviews(reviews, "2026-12-20", today)), ["later"]);
  assert.deepEqual(ids(selectStudyReviews(reviews, "2026-12-14", today)), []);
  assert.equal(countOverdueStudyReviews(reviews, today), 1);
});
