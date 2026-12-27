/**
 * Supabase との読み書き（ブラウザ側）。RLS で自分の行だけが対象になる。
 * user_id は DB の default auth.uid() で入るので送らない。
 * 読み取りは Claude（MCP）からも使うので、そのユーザーのクライアントを渡せる。
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { addDays, jstToIso, todayJst, type Ymd } from "@/lib/date";
import type { ScheduleData } from "@/lib/schedule";
import type { Colors, Repeat, RoutineLog, ScheduleEvent, StudyReview, Task, TaskKind } from "@/lib/types";
import { studyDayOf, studyDueCutoffIso } from "@/lib/study";
import type { MonthCategory } from "@/lib/settings";

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/** 期間 [from, to]（日本時間の日付、両端含む）の表示に必要なデータをまとめて取る */
export async function fetchSchedule(
  from: Ymd,
  to: Ymd,
  supabase: SupabaseClient = createClient(),
): Promise<ScheduleData> {
  const startIso = jstToIso(from);
  const endIso = jstToIso(addDays(to, 1));

  const today = todayJst();
  const [tasks, logs, events, reviews] = await Promise.all([
    // 未完了のタスクすべて + 期間内（以降）に完了したタスク
    supabase.from("tasks").select("*").or(`done.eq.false,done_at.gte."${startIso}"`),
    supabase.from("routine_logs").select("*").gte("done_on", from).lte("done_on", to),
    fetchEvents(supabase, from, to, startIso, endIso),
    // 復習は今日（遅れている分を含む）と先の日に出す。過去の日だけを見ているときは取らない
    today <= to ? fetchStudyReviews(supabase, to) : Promise.resolve([]),
  ]);

  return {
    tasks: check<Task[]>(tasks),
    logs: check<RoutineLog[]>(logs),
    events: check<ScheduleEvent[]>(events),
    reviews,
  };
}

/**
 * 復習アプリの、until の日までに復習日が来る問題(遅れている分を含む。一時停止中は除く)。
 * 復習アプリの表(study_*)は同じプロジェクトにあり、RLS で自分の行だけが返る。
 * 表がまだ無いなど取れないときは、スケジュールの表示を止めないよう空にする。
 */
async function fetchStudyReviews(supabase: SupabaseClient, until: Ymd): Promise<StudyReview[]> {
  const res = await supabase
    .from("study_review_states")
    .select("due, study_items!inner(id, title, tag, is_archived)")
    .eq("study_items.is_archived", false)
    .lt("due", studyDueCutoffIso(until));
  if (res.error) return [];
  // 関連は1件のオブジェクトで返るが、型の上では配列のこともあるので両方受ける
  type Item = { id: string; title: string; tag: string | null };
  type Row = { due: string; study_items: Item | Item[] | null };
  return (res.data as unknown as Row[]).flatMap((r) => {
    const item = Array.isArray(r.study_items) ? r.study_items[0] : r.study_items;
    return item ? [{ id: item.id, title: item.title, tag: item.tag, dueDay: studyDayOf(r.due) }] : [];
  });
}

/** 期間にかかる予定 + 期間より前に始まった繰り返しの予定（どの日に出るかは lib/schedule.ts で決める） */
async function fetchEvents(supabase: SupabaseClient, from: Ymd, to: Ymd, startIso: string, endIso: string) {
  const inRange =
    `and(all_day.eq.true,start_date.lte.${to},end_date.gte.${from}),` +
    `and(all_day.eq.false,start_at.lt."${endIso}",end_at.gte."${startIso}")`;
  const res = await supabase
    .from("events")
    .select("*")
    .or(`${inRange},and(repeat.neq.none,or(repeat_until.is.null,repeat_until.gte.${from}))`);
  // 繰り返しの列を足すSQLがまだなら（列が無いエラー）、繰り返し抜きで読み直す
  if (res.error?.code === "42703") return supabase.from("events").select("*").or(inRange);
  return res;
}

// ---------- tasks ----------

export type TaskInput = {
  title: string;
  memo: string | null;
  kind: TaskKind;
  weekdays: number[];
  do_date: Ymd | null;
  due_date: Ymd | null;
  due_time: string | null;
};

export async function createTask(input: TaskInput): Promise<Task> {
  const supabase = createClient();
  return check<Task>(await supabase.from("tasks").insert(input).select().single());
}

export async function updateTask(id: string, input: Partial<TaskInput>): Promise<Task> {
  const supabase = createClient();
  return check<Task>(await supabase.from("tasks").update(input).eq("id", id).select().single());
}

export async function deleteTask(id: string): Promise<void> {
  const supabase = createClient();
  check(await supabase.from("tasks").delete().eq("id", id));
}

export async function setTaskDone(id: string, done: boolean): Promise<Task> {
  const supabase = createClient();
  return check<Task>(
    await supabase
      .from("tasks")
      .update({ done, done_at: done ? new Date().toISOString() : null })
      .eq("id", id)
      .select()
      .single(),
  );
}

// ---------- routine_logs ----------

export async function logRoutine(taskId: string, day: Ymd): Promise<RoutineLog> {
  const supabase = createClient();
  return check<RoutineLog>(
    await supabase
      .from("routine_logs")
      .upsert({ task_id: taskId, done_on: day }, { onConflict: "task_id,done_on" })
      .select()
      .single(),
  );
}

export async function unlogRoutine(taskId: string, day: Ymd): Promise<void> {
  const supabase = createClient();
  check(await supabase.from("routine_logs").delete().eq("task_id", taskId).eq("done_on", day));
}

// ---------- events ----------

export type EventInput = {
  title: string;
  memo: string | null;
  all_day: boolean;
  start_date: Ymd | null;
  end_date: Ymd | null;
  start_at: string | null;
  end_at: string | null;
  // 繰り返し（送らなければDBの初期値＝繰り返さない）
  repeat?: Repeat;
  repeat_weekdays?: number[];
  repeat_until?: Ymd | null;
  repeat_skips?: Ymd[];
  // 予定だけの色（送らなければ null＝区分の色。SQL実行前でも保存できるよう、色を選んだときだけ送る）
  color?: string | null;
};

export async function createEvent(input: EventInput): Promise<ScheduleEvent> {
  const supabase = createClient();
  return check<ScheduleEvent>(await supabase.from("events").insert(input).select().single());
}

export async function updateEvent(id: string, input: Partial<EventInput>): Promise<ScheduleEvent> {
  const supabase = createClient();
  return check<ScheduleEvent>(
    await supabase.from("events").update(input).eq("id", id).select().single(),
  );
}

export async function deleteEvent(id: string): Promise<void> {
  const supabase = createClient();
  check(await supabase.from("events").delete().eq("id", id));
}

// ---------- user_settings ----------

export async function saveColors(userId: string, colors: Colors): Promise<void> {
  const supabase = createClient();
  check(
    await supabase
      .from("user_settings")
      .upsert({ user_id: userId, colors, updated_at: new Date().toISOString() }),
  );
}

export async function saveMonthCategories(userId: string, monthCategories: MonthCategory[]): Promise<void> {
  const supabase = createClient();
  check(
    await supabase
      .from("user_settings")
      .upsert({ user_id: userId, month_categories: monthCategories, updated_at: new Date().toISOString() }),
  );
}
