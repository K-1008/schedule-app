/**
 * Claude（MCP）に渡すツール。ログインしたユーザーとしてDBを読み書きする（RLS が効く）。
 * 入力のチェックと文章化は core.ts（テストあり）。
 */
import type { McpServer } from "@modelcontextprotocol/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { fetchSchedule } from "@/lib/data";
import { todayJst, type Ymd } from "@/lib/date";
import type { ScheduleEvent, Task } from "@/lib/types";
import { userClient } from "./auth";
import {
  buildEventRow,
  buildEventUpdate,
  buildTaskRow,
  buildTaskUpdate,
  eventWhen,
  formatSchedule,
  isYmd,
  postponeChange,
  rangeDays,
  skipChange,
  type UpdateEventInput,
  type UpdateTaskInput,
} from "./core";

type ToolResult = { content: { type: "text"; text: string }[]; isError?: boolean };
const text = (t: string): ToolResult => ({ content: [{ type: "text", text: t }] });
const error = (t: string): ToolResult => ({ content: [{ type: "text", text: t }], isError: true });

const ymd = z.string().describe("日付（日本時間）YYYY-MM-DD");
const weekdays = z.array(z.number().int().min(0).max(6)).describe("曜日の番号 0=日 1=月 2=火 3=水 4=木 5=金 6=土");

type Ctx = { http?: { authInfo?: { token: string } } };

/** ツールの中身をログイン済みのクライアントで実行する。DBのエラーは文章で返す */
function withDb<A>(fn: (args: A, db: SupabaseClient, today: Ymd) => Promise<ToolResult>) {
  return async (args: A, ctx: Ctx): Promise<ToolResult> => {
    const token = ctx.http?.authInfo?.token;
    if (!token) return error("ログインが必要です");
    try {
      return await fn(args, userClient(token), todayJst());
    } catch (e) {
      return error(`保存または読み込みに失敗しました: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
}

async function findTask(db: SupabaseClient, id: string): Promise<Task | null> {
  const { data, error: err } = await db.from("tasks").select("*").eq("id", id).maybeSingle();
  if (err) throw new Error(err.message);
  return data as Task | null;
}

async function findEvent(db: SupabaseClient, id: string): Promise<ScheduleEvent | null> {
  const { data, error: err } = await db.from("events").select("*").eq("id", id).maybeSingle();
  if (err) throw new Error(err.message);
  return data as ScheduleEvent | null;
}

const KIND_LABEL = { today: "今日のタスク", routine: "定期タスク", deadline: "締め切り", someday: "いつかやる" } as const;

export function registerTools(server: McpServer) {
  server.registerTool(
    "list_items",
    {
      title: "予定とタスクを見る",
      description:
        "スケジュールアプリの予定・タスク・定期タスク・締め切りを日・週・月の単位で返す。日付は日本時間。" +
        "range=day ならアプリの今日の表示と同じ4区分（今日ならいつかやるも）。各行の [id: ...] はタスクなら complete_task・uncomplete_task・postpone_task・update_task・delete_task、予定なら update_event・delete_event・skip_event_occurrence に使う。",
      inputSchema: z.object({
        range: z.enum(["day", "week", "month"]).default("day").describe("day=1日 / week=月曜始まりの1週間 / month=その月"),
        date: ymd.optional().describe("基準の日（日本時間 YYYY-MM-DD）。省略すると今日"),
      }),
      annotations: { readOnlyHint: true },
    },
    withDb(async ({ range, date }: { range: "day" | "week" | "month"; date?: string }, db, today) => {
      const day = date ?? today;
      if (!isYmd(day)) return error(`日付は YYYY-MM-DD で指定してください: ${day}`);
      const days = rangeDays(range, day);
      const data = await fetchSchedule(days[0], days[days.length - 1], db);
      return text(formatSchedule(data, range, day, today, new Date()));
    }),
  );

  server.registerTool(
    "add_task",
    {
      title: "タスクを追加",
      description:
        "タスクを追加する。kind: today=その日にやるタスク（date 省略で今日）、deadline=締め切り（date 必須、time で時刻）、" +
        "routine=定期タスク（weekdays 必須。毎日なら0〜6すべて）、someday=日付の決まっていないタスク。",
      inputSchema: z.object({
        kind: z.enum(["today", "deadline", "routine", "someday"]),
        title: z.string().min(1).max(200),
        memo: z.string().max(2000).optional(),
        date: ymd.optional().describe("today ならやる日、deadline なら締め切り日"),
        time: z.string().optional().describe("締め切りの時刻 HH:MM（省略で終日）"),
        weekdays: weekdays.optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    withDb(async (args: Parameters<typeof buildTaskRow>[0], db, today) => {
      const row = buildTaskRow(args, today);
      if (!row.ok) return error(row.error);
      const { data, error: err } = await db.from("tasks").insert(row.value).select("id").single();
      if (err) throw new Error(err.message);
      return text(`${KIND_LABEL[row.value.kind]}「${row.value.title}」を追加しました [id: ${data.id}]`);
    }),
  );

  server.registerTool(
    "add_event",
    {
      title: "予定を追加",
      description:
        "予定を追加する。時刻は日本時間。all_day=true なら start/end は YYYY-MM-DD（end 省略で1日）。" +
        "all_day=false なら start/end は YYYY-MM-DDTHH:MM（end 省略で1時間）。" +
        "繰り返すときは repeat（daily/weekly/monthly）。weekly は repeat_weekdays で曜日（省略で1回目の曜日）、repeat_until で終わりの日。" +
        "color で予定だけの色を付けられる（省略でいつもの予定の色）。",
      inputSchema: z.object({
        title: z.string().min(1).max(200),
        memo: z.string().max(2000).optional(),
        all_day: z.boolean().default(false),
        start: z.string().describe("終日: YYYY-MM-DD / 時間指定: YYYY-MM-DDTHH:MM（日本時間）"),
        end: z.string().optional(),
        repeat: z.enum(["none", "daily", "weekly", "monthly"]).optional(),
        repeat_weekdays: weekdays.optional(),
        repeat_until: ymd.optional(),
        color: z.string().max(20).optional().describe("色の名前（紫・青・緑・オレンジ など。設定画面と同じ選択肢）。空文字でいつもの予定の色"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false },
    },
    withDb(async (args: Parameters<typeof buildEventRow>[0], db) => {
      const row = buildEventRow(args);
      if (!row.ok) return error(row.error);
      const { data, error: err } = await db.from("events").insert(row.value).select("id").single();
      if (err) throw new Error(err.message);
      return text(`予定「${row.value.title}」を追加しました [id: ${data.id}]`);
    }),
  );

  server.registerTool(
    "complete_task",
    {
      title: "タスクを完了にする",
      description:
        "タスクを完了にする。id は list_items の [id: ...]。定期タスクはその日（date、省略で今日）だけ完了になり、次の指定曜日にまた出る。",
      inputSchema: z.object({
        task_id: z.string().describe("タスクの id"),
        date: ymd.optional().describe("定期タスクを完了にする日。省略で今日"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    withDb(async ({ task_id, date }: { task_id: string; date?: string }, db, today) => {
      const task = await findTask(db, task_id);
      if (!task) return error("そのタスクが見つかりません。list_items で id を確かめてください");
      if (task.kind === "routine") {
        const day = date ?? today;
        if (!isYmd(day)) return error(`日付は YYYY-MM-DD で指定してください: ${day}`);
        const { error: err } = await db
          .from("routine_logs")
          .upsert({ task_id: task.id, done_on: day }, { onConflict: "task_id,done_on" });
        if (err) throw new Error(err.message);
        return text(`定期タスク「${task.title}」を${day}の分だけ完了にしました`);
      }
      if (task.done) return text(`「${task.title}」はもう完了しています`);
      const { error: err } = await db
        .from("tasks")
        .update({ done: true, done_at: new Date().toISOString() })
        .eq("id", task.id);
      if (err) throw new Error(err.message);
      return text(`「${task.title}」を完了にしました`);
    }),
  );

  server.registerTool(
    "postpone_task",
    {
      title: "タスクを別の日に移す",
      description:
        "タスクを別の日に移す。今日のタスクはやる日、締め切りは締め切り日を変える。いつかやるはその日の今日のタスクになる。定期タスクは移せない。",
      inputSchema: z.object({
        task_id: z.string().describe("タスクの id"),
        date: ymd.describe("移す先の日（日本時間 YYYY-MM-DD）"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    withDb(async ({ task_id, date }: { task_id: string; date: string }, db) => {
      const task = await findTask(db, task_id);
      if (!task) return error("そのタスクが見つかりません。list_items で id を確かめてください");
      const change = postponeChange(task, date);
      if (!change.ok) return error(change.error);
      const { error: err } = await db.from("tasks").update(change.value).eq("id", task.id);
      if (err) throw new Error(err.message);
      return text(`「${task.title}」を${date}に移しました`);
    }),
  );

  server.registerTool(
    "update_event",
    {
      title: "予定を変更",
      description:
        "予定のタイトル・メモ・日時・繰り返し・色を変える。event_id は list_items の予定の [id: ...]。指定しなかった項目は今のまま。" +
        "日時の形は add_event と同じ（日本時間。終日: YYYY-MM-DD / 時間指定: YYYY-MM-DDTHH:MM）。start だけ変えると長さを保って動かす。" +
        "終日⇔時間指定を切り替えるときは start も指定する。繰り返しの予定は、すべての回に反映する（1回だけの変更はできない）。" +
        "memo と repeat_until は空文字で消せる。repeat=none で繰り返しをやめる。",
      inputSchema: z.object({
        event_id: z.string().describe("予定の id"),
        title: z.string().min(1).max(200).optional(),
        memo: z.string().max(2000).optional(),
        all_day: z.boolean().optional(),
        start: z.string().optional().describe("終日: YYYY-MM-DD / 時間指定: YYYY-MM-DDTHH:MM（日本時間）"),
        end: z.string().optional(),
        repeat: z.enum(["none", "daily", "weekly", "monthly"]).optional(),
        repeat_weekdays: weekdays.optional(),
        repeat_until: z.string().optional().describe("繰り返しの終わりの日 YYYY-MM-DD。空文字で終わりなし"),
        color: z.string().max(20).optional().describe("色の名前（紫・青・緑・オレンジ など。設定画面と同じ選択肢）。空文字でいつもの予定の色"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    withDb(async ({ event_id, ...changes }: UpdateEventInput & { event_id: string }, db) => {
      const event = await findEvent(db, event_id);
      if (!event) return error("その予定が見つかりません。list_items で id を確かめてください");
      const row = buildEventUpdate(event, changes);
      if (!row.ok) return error(row.error);
      const { data, error: err } = await db.from("events").update(row.value).eq("id", event.id).select("*").single();
      if (err) throw new Error(err.message);
      const after = data as ScheduleEvent;
      const before = `${event.title}（${eventWhen(event)}）`;
      const now = `${after.title}（${eventWhen(after)}）`;
      return text(`予定を変更しました: ${before} → ${now} [id: ${after.id}]`);
    }),
  );

  server.registerTool(
    "delete_event",
    {
      title: "予定を削除",
      description:
        "予定を削除する。event_id は list_items の予定の [id: ...]。繰り返しの予定は、すべての回が消える。元に戻せないので、消す前に内容を確かめること。",
      inputSchema: z.object({
        event_id: z.string().describe("予定の id"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
    },
    withDb(async ({ event_id }: { event_id: string }, db) => {
      const event = await findEvent(db, event_id);
      if (!event) return error("その予定が見つかりません。list_items で id を確かめてください");
      const { error: err } = await db.from("events").delete().eq("id", event.id);
      if (err) throw new Error(err.message);
      return text(`予定「${event.title}」（${eventWhen(event)}）を削除しました`);
    }),
  );

  server.registerTool(
    "update_task",
    {
      title: "タスクを変更",
      description:
        "タスク（今日のタスク・締め切り・定期タスク・いつかやる）のタイトル・メモ・日付・時刻・曜日・種類を変える。task_id は list_items の [id: ...]。" +
        "指定しなかった項目は今のまま。date は today ならやる日、deadline なら締め切り日。time は締め切りの時刻 HH:MM（空文字で終日）。" +
        "weekdays は定期タスクの曜日。kind で種類を変えられる（日付は引き継ぐ）。memo は空文字で消せる。",
      inputSchema: z.object({
        task_id: z.string().describe("タスクの id"),
        kind: z.enum(["today", "deadline", "routine", "someday"]).optional(),
        title: z.string().min(1).max(200).optional(),
        memo: z.string().max(2000).optional(),
        date: ymd.optional(),
        time: z.string().optional().describe("締め切りの時刻 HH:MM。空文字で終日"),
        weekdays: weekdays.optional(),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    withDb(async ({ task_id, ...changes }: UpdateTaskInput & { task_id: string }, db, today) => {
      const task = await findTask(db, task_id);
      if (!task) return error("そのタスクが見つかりません。list_items で id を確かめてください");
      const row = buildTaskUpdate(task, changes, today);
      if (!row.ok) return error(row.error);
      const { error: err } = await db.from("tasks").update(row.value).eq("id", task.id);
      if (err) throw new Error(err.message);
      return text(`${KIND_LABEL[row.value.kind]}「${row.value.title}」に変更しました [id: ${task.id}]`);
    }),
  );

  server.registerTool(
    "delete_task",
    {
      title: "タスクを削除",
      description:
        "タスクを1件削除する（定期タスクなら、これまでの完了の記録も消える）。task_id は list_items の [id: ...]。" +
        "元に戻せないので、消す前に内容を確かめること。完了にするだけなら complete_task を使う。",
      inputSchema: z.object({
        task_id: z.string().describe("タスクの id"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true },
    },
    withDb(async ({ task_id }: { task_id: string }, db) => {
      const task = await findTask(db, task_id);
      if (!task) return error("そのタスクが見つかりません。list_items で id を確かめてください");
      const { error: err } = await db.from("tasks").delete().eq("id", task.id);
      if (err) throw new Error(err.message);
      return text(`${KIND_LABEL[task.kind]}「${task.title}」を削除しました`);
    }),
  );

  server.registerTool(
    "uncomplete_task",
    {
      title: "タスクの完了を取り消す",
      description:
        "完了にしたタスクを未完了に戻す。task_id は list_items の [id: ...]（1日分の表示の「この日に完了したもの」に出る）。" +
        "定期タスクはその日（date、省略で今日）の完了だけを取り消す。",
      inputSchema: z.object({
        task_id: z.string().describe("タスクの id"),
        date: ymd.optional().describe("定期タスクの完了を取り消す日。省略で今日"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    withDb(async ({ task_id, date }: { task_id: string; date?: string }, db, today) => {
      const task = await findTask(db, task_id);
      if (!task) return error("そのタスクが見つかりません。list_items で id を確かめてください");
      if (task.kind === "routine") {
        const day = date ?? today;
        if (!isYmd(day)) return error(`日付は YYYY-MM-DD で指定してください: ${day}`);
        const { data, error: err } = await db
          .from("routine_logs")
          .delete()
          .eq("task_id", task.id)
          .eq("done_on", day)
          .select("id");
        if (err) throw new Error(err.message);
        if (!data?.length) return text(`定期タスク「${task.title}」は${day}に完了していません`);
        return text(`定期タスク「${task.title}」の${day}の完了を取り消しました`);
      }
      if (!task.done) return text(`「${task.title}」はまだ完了していません`);
      const { error: err } = await db.from("tasks").update({ done: false, done_at: null }).eq("id", task.id);
      if (err) throw new Error(err.message);
      return text(`「${task.title}」を未完了に戻しました`);
    }),
  );

  server.registerTool(
    "skip_event_occurrence",
    {
      title: "繰り返しの予定を1回だけ休みにする",
      description:
        "繰り返しの予定の、指定した日の回だけを休みにする（ほかの回はそのまま）。event_id は list_items の予定の [id: ...]、date はその回の日（日本時間 YYYY-MM-DD）。" +
        "undo=true で休みを取り消す（list_items の「休み: …」に出ている日を指定）。予定そのものを消すなら delete_event。",
      inputSchema: z.object({
        event_id: z.string().describe("予定の id"),
        date: ymd.describe("休みにする回の日"),
        undo: z.boolean().default(false).describe("true なら休みを取り消す"),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    withDb(async ({ event_id, date, undo }: { event_id: string; date: string; undo: boolean }, db) => {
      const event = await findEvent(db, event_id);
      if (!event) return error("その予定が見つかりません。list_items で id を確かめてください");
      const change = skipChange(event, date, undo);
      if (!change.ok) return error(change.error);
      const { error: err } = await db.from("events").update({ repeat_skips: change.value.repeat_skips }).eq("id", event.id);
      if (err) throw new Error(err.message);
      return text(
        undo
          ? `予定「${event.title}」の${change.value.day}の休みを取り消しました`
          : `予定「${event.title}」の${change.value.day}の回を休みにしました`,
      );
    }),
  );
}
