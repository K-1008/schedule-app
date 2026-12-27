"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Columns4, Grid2x2, Inbox, NotebookPen, Plus, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { colorVars, cssVar } from "@/lib/colors";
import {
  addDays,
  addMonths,
  diffDays,
  formatMd,
  formatYm,
  monthGrid,
  todayJst,
  weekdayOf,
  WEEKDAY_LABELS,
  weekDays,
  type Ymd,
} from "@/lib/date";
import {
  createEvent,
  createTask,
  deleteEvent,
  deleteTask,
  fetchSchedule,
  logRoutine,
  setTaskDone,
  unlogRoutine,
  updateEvent,
  updateTask,
  type EventInput,
  type TaskInput,
  saveMonthCategories,
} from "@/lib/data";

/** ドラッグで変わる日時の列だけを取り出す */
function eventDates(e: ScheduleEvent): Partial<EventInput> {
  return { start_date: e.start_date, end_date: e.end_date, start_at: e.start_at, end_at: e.end_at };
}
import { toggleMonthCategory, type MonthCategory } from "@/lib/settings";
import { useSwipe } from "./use-swipe";
import { KeyboardHelp } from "./keyboard-help";
import { fetchRange, viewRange, VIEW_COOKIE, type View } from "@/lib/view";
import { holidayName } from "@/lib/holidays";
import { selectDay, selectSomeday, shiftEvent, type ScheduleData } from "@/lib/schedule";
import { createClient } from "@/lib/supabase/client";
import { clearCachedPages } from "@/components/service-worker";
import { CATEGORY_LABELS, type Category, type Colors, type RoutineLog, type ScheduleEvent, type Task } from "@/lib/types";
import { DayView, leavingKey, type DayHandlers, type Layout } from "./day-view";
import { WeekView } from "./week-view";
import { CategoryToggles, MonthView } from "./month-view";
import { studyAddUrl } from "@/lib/study";
import { Editor, type EditTarget } from "./editor";
import { Toasts, type Toast } from "./toasts";
import { SomedayPanel, type ScheduleMode } from "./someday-panel";


const LAYOUT_KEY = "schedule.layout";
const SOMEDAY_OPEN_KEY = "schedule.somedayOpen";
const FADE_MS = 350;

const TAB_LABELS: Record<Category, string> = {
  today: "タスク",
  event: "予定",
  routine: "定期",
  deadline: "締切",
  someday: "いつか",
};

/** ログインが無い・切れている・取り消されたときのエラーか（通信エラーなどは false） */
function isAuthError(e: { name?: string; status?: number }): boolean {
  return e.name === "AuthSessionMissingError" || e.status === 401 || e.status === 403;
}

/** サーバーで取ったデータを「取ったばかり」とみなす長さ（これより古ければ端末に残した画面） */
const FRESH_MS = 60_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function Dashboard({
  userId,
  initialColors,
  initialMonthCategories,
  initialDay,
  initialView = "day",
  initialData,
  initialAt,
}: {
  userId: string;
  initialColors: Colors;
  initialMonthCategories: MonthCategory[];
  /** サーバーで先に取った「今日」の分（取れなければ null で、画面側で取る） */
  initialDay?: Ymd;
  /** 最後に選んだ表示（Cookie）。initialData はこの表示の期間で取ってある */
  initialView?: View;
  initialData?: ScheduleData | null;
  /** initialData をサーバーで取った時刻（端末に残した画面から開いたときは古い） */
  initialAt?: number;
}) {

  // ---- 時刻（1分ごとに更新。日付が変わったら「今日」も変わる） ----
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  const today = todayJst(now);

  const [view, setView] = useState<View>(initialView);
  // 選んだ表示を覚えておき、開き直したときもその表示で始める（サーバーが Cookie を読む）。
  // 開くたびに書き直すのは、iPhone の Safari が JavaScript で付けた Cookie を7日ほどで消すため
  useEffect(() => {
    document.cookie = `${VIEW_COOKIE}=${view}; path=/; max-age=31536000; samesite=lax`;
  }, [view]);
  const [date, setDate] = useState<Ymd>(today);
  // 「今日」を見ている間に日付が変わったら、新しい今日に合わせる
  const prevToday = useRef(today);
  useEffect(() => {
    if (prevToday.current !== today) {
      const old = prevToday.current;
      prevToday.current = today;
      setDate((d) => (d === old ? today : d));
    }
  }, [today]);

  // ---- PCの配置（2×2 / 4列）はブラウザに保存 ----
  const [layout, setLayout] = useState<Layout>("grid");
  useEffect(() => {
    const saved = window.localStorage.getItem(LAYOUT_KEY);
    if (saved === "grid" || saved === "columns") setLayout(saved);
  }, []);
  const changeLayout = (l: Layout) => {
    setLayout(l);
    window.localStorage.setItem(LAYOUT_KEY, l);
  };

  const [mobileTab, setMobileTab] = useState<Category>("today");

  // ---- 月表示に出す区分（アカウントに保存） ----
  const [monthCategories, setMonthCategories] = useState<MonthCategory[]>(initialMonthCategories);
  const monthSaveSeq = useRef(0);
  const monthSaved = useRef(initialMonthCategories); // 最後に保存できた値
  const toggleMonth = (c: MonthCategory) => {
    const next = toggleMonthCategory(monthCategories, c);
    if (next === monthCategories) return;
    setMonthCategories(next);
    const seq = ++monthSaveSeq.current;
    saveMonthCategories(userId, next).then(
      () => {
        if (seq === monthSaveSeq.current) monthSaved.current = next;
      },
      (e) => {
        // 失敗したら、後から別の操作をしていなければ最後に保存できた値に戻す
        if (seq === monthSaveSeq.current) setMonthCategories(monthSaved.current);
        setError(`月表示の設定を保存できませんでした: ${errorMessage(e)}`);
      },
    );
  };

  // ---- PCの「いつかやる」欄 ----
  // 今日の表示: 横の列として開閉（状態はブラウザに保存）
  // 週・月の表示: カレンダーを縮めないよう、最初は閉じておき、開くと右からかぶせて出す
  const [somedayDayOpen, setSomedayDayOpen] = useState(true);
  const [somedayOverlayOpen, setSomedayOverlayOpen] = useState(false);
  useEffect(() => {
    if (window.localStorage.getItem(SOMEDAY_OPEN_KEY) === "0") setSomedayDayOpen(false);
  }, []);
  const setSomedayOpen = (open: boolean) => {
    if (view === "day") {
      setSomedayDayOpen(open);
      window.localStorage.setItem(SOMEDAY_OPEN_KEY, open ? "1" : "0");
    } else {
      setSomedayOverlayOpen(open);
    }
  };

  // ---- 表示期間とデータ ----
  const week = useMemo(() => weekDays(date), [date]);
  const grid = useMemo(() => monthGrid(date), [date]);
  const [from, to] = viewRange(view, date);
  // 取りに行く期間は表示より前後に1つずつ広い（lib/view.ts）
  const [fetchFrom, fetchTo] = fetchRange(view, date);

  const [data, setData] = useState<ScheduleData | null>(initialData ?? null);
  // data がどの期間の分か（前後に広げて取った期間）。いまの表示期間が入っていなければ、
  // 前の期間のままなので「予定が無い」ように見える。その間は薄くして「読み込み中」を出す。
  // 前後の日・月へ移っただけなら先に取った分に入っているので、薄くせずにそのまま出す
  const [loaded, setLoaded] = useState<[Ymd, Ymd] | null>(
    initialData && initialDay ? fetchRange(initialView, initialDay) : null,
  );
  const loading = !!data && !(loaded && loaded[0] <= from && to <= loaded[1]);
  // サーバーで先に取った分がいまの表示期間と同じで、取ったばかりなら、最初の読み込みを省く。
  // 端末に残した画面（public/sw.js）から開いたときは古いので、すぐ読み直す
  const skipFirstLoad = useRef(
    !!initialData && initialDay === date && Date.now() - (initialAt ?? 0) < FRESH_MS,
  );
  const fromCachedPage = useRef(!!initialData && !skipFirstLoad.current);
  const [error, setError] = useState<string | null>(null);
  const reqId = useRef(0);
  // 手元で変更した回数。読み込み中に変更があれば、その結果は古いので読み直す
  const mutationSeq = useRef(0);

  const load = useCallback(async () => {
    const id = ++reqId.current;
    const seq = mutationSeq.current;
    try {
      const d = await fetchSchedule(fetchFrom, fetchTo);
      if (id !== reqId.current) return;
      if (seq !== mutationSeq.current) {
        loadRef.current();
        return;
      }
      setData(d);
      setLoaded([fetchFrom, fetchTo]);
      setError(null);
    } catch (e) {
      if (id !== reqId.current) return;
      setError(
        typeof navigator !== "undefined" && !navigator.onLine
          ? "オフラインです。電波の届く所で「再読み込み」を押してください。"
          : `データを読み込めませんでした: ${errorMessage(e)}`,
      );
    }
  }, [fetchFrom, fetchTo]);

  // 電波が戻ったら、読み込めなかった分を自動で読み直す
  useEffect(() => {
    const onOnline = () => {
      setError(null);
      loadRef.current();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  // 「元に戻す」などあとから呼ばれる処理が、常に今の表示期間で読み直せるようにする
  const loadRef = useRef(load);
  useEffect(() => {
    loadRef.current = load;
    if (skipFirstLoad.current) {
      skipFirstLoad.current = false;
      return;
    }
    if (fromCachedPage.current) {
      fromCachedPage.current = false;
      // 端末に残した画面から開いた: ログインが切れていたらログイン画面へ（古い画面を出し続けない）
      // 別の人の画面が残っていたら、消して開き直す
      createClient()
        .auth.getUser()
        .then(
          async ({ data: { user }, error }) => {
            // 通信できないだけ（ログインの問題ではない）なら、そのまま読み直す（ログアウトさせない）
            if (!user && error && !isAuthError(error)) {
              loadRef.current();
            } else if (!user) {
              await clearCachedPages();
              window.location.replace("/auth/login");
            } else if (user.id !== userId) {
              await clearCachedPages();
              window.location.reload();
            } else {
              loadRef.current();
            }
          },
          () => loadRef.current(),
        );
      return;
    }
    load();
  }, [load, userId]);

  // 別の端末で変更した分を、画面に戻ってきたときに読み直す
  useEffect(() => {
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  // ---- 手元の状態を書き換える小さな関数（書き換えたら mutationSeq を進める） ----
  const update = (fn: (d: ScheduleData) => ScheduleData) => {
    mutationSeq.current++;
    setData((d) => d && fn(d));
  };
  const putTask = (t: Task) =>
    update((d) => ({ ...d, tasks: [...d.tasks.filter((x) => x.id !== t.id), t] }));
  const dropTask = (id: string) =>
    update((d) => ({ ...d, tasks: d.tasks.filter((x) => x.id !== id) }));
  const putEvent = (e: ScheduleEvent) =>
    update((d) => ({ ...d, events: [...d.events.filter((x) => x.id !== e.id), e] }));
  const dropEvent = (id: string) =>
    update((d) => ({ ...d, events: d.events.filter((x) => x.id !== id) }));
  const putLog = (l: RoutineLog) =>
    update((d) => ({
      ...d,
      logs: [...d.logs.filter((x) => !(x.task_id === l.task_id && x.done_on === l.done_on)), l],
    }));
  const dropLog = (taskId: string, day: Ymd) =>
    update((d) => ({ ...d, logs: d.logs.filter((x) => !(x.task_id === taskId && x.done_on === day)) }));

  const fail = (e: unknown) => {
    setError(`保存できませんでした: ${errorMessage(e)}`);
    loadRef.current();
  };

  // ---- 「元に戻す」 ----
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(0);
  const dismissToast = useCallback((id: number) => setToasts((ts) => ts.filter((t) => t.id !== id)), []);
  const pushToast = (message: string, undo?: () => void) =>
    setToasts((ts) => [...ts.slice(-2), { id: ++toastId.current, message, undo }]);

  // ---- 完了・未完了 ----
  const [leaving, setLeaving] = useState<Set<string>>(new Set());

  const uncomplete = async (category: Category, task: Task, day: Ymd) => {
    try {
      if (category === "routine") {
        await unlogRoutine(task.id, day);
        dropLog(task.id, day);
      } else {
        putTask(await setTaskDone(task.id, false));
      }
    } catch (e) {
      fail(e);
    }
  };

  const complete = async (category: Category, task: Task, day: Ymd) => {
    const key = leavingKey(category, task.id, day);
    setLeaving((s) => new Set(s).add(key));
    try {
      // 保存と、薄くなるアニメーションの両方を待ってから一覧から外す
      const [saved] = await Promise.all([
        category === "routine" ? logRoutine(task.id, day) : setTaskDone(task.id, true),
        sleep(FADE_MS),
      ]);
      if (category === "routine") putLog(saved as RoutineLog);
      else putTask(saved as Task);
      pushToast(`「${task.title}」を完了しました`, () => uncomplete(category, task, day));
    } catch (e) {
      fail(e);
    } finally {
      setLeaving((s) => {
        const n = new Set(s);
        n.delete(key);
        return n;
      });
    }
  };

  // ---- タスクを別の区分・日付へ移す（薄くして消し、「元に戻す」を出す） ----
  const moveTask = async (
    task: Task,
    src: { category: Category; day: Ymd },
    patch: Partial<TaskInput>,
    undoPatch: Partial<TaskInput>,
    message: string,
  ) => {
    const key = leavingKey(src.category, task.id, src.day);
    setLeaving((s) => new Set(s).add(key));
    try {
      const [saved] = await Promise.all([updateTask(task.id, patch), sleep(FADE_MS)]);
      putTask(saved);
      pushToast(message, async () => {
        try {
          putTask(await updateTask(task.id, undoPatch));
        } catch (e) {
          fail(e);
        }
      });
    } catch (e) {
      fail(e);
    } finally {
      setLeaving((s) => {
        const n = new Set(s);
        n.delete(key);
        return n;
      });
    }
  };
  // ---- 「明日へ」: 表示している日の翌日に回す ----
  const postpone = (task: Task, day: Ymd) => {
    const next = addDays(day, 1);
    return moveTask(
      task,
      { category: "today", day },
      { do_date: next },
      { do_date: task.do_date },
      `「${task.title}」を${formatMd(next)}に回しました`,
    );
  };

  // ---- 週表示のドラッグで別の日へ動かす（すぐ画面に反映し、「元に戻す」を出す） ----
  const dragTask = async (task: Task, fromDay: Ymd, toDay: Ymd) => {
    // 今日のタスクはやる日、締め切りは締め切り日を変える
    const field = task.kind === "deadline" ? "due_date" : "do_date";
    if (task.kind !== "today" && task.kind !== "deadline") return;
    const before = task[field];
    putTask({ ...task, [field]: toDay });
    try {
      putTask(await updateTask(task.id, { [field]: toDay }));
      pushToast(`「${task.title}」を${formatMd(toDay)}に移しました`, async () => {
        try {
          putTask(await updateTask(task.id, { [field]: before }));
        } catch (e) {
          fail(e);
        }
      });
    } catch (e) {
      fail(e);
    }
  };
  const dragEvent = async (event: ScheduleEvent, fromDay: Ymd, toDay: Ymd) => {
    const moved = shiftEvent(event, diffDays(fromDay, toDay));
    putEvent(moved);
    try {
      putEvent(await updateEvent(event.id, eventDates(moved)));
      pushToast(`「${event.title}」を${formatMd(toDay)}に移しました`, async () => {
        try {
          putEvent(await updateEvent(event.id, eventDates(event)));
        } catch (e) {
          fail(e);
        }
      });
    } catch (e) {
      fail(e);
    }
  };

  // ---- 「いつかやる」から日付を決めて出す ----
  const BACK_TO_SOMEDAY: Partial<TaskInput> = { kind: "someday", do_date: null, due_date: null, due_time: null };
  const moveFromSomeday = (task: Task, patch: Partial<TaskInput>, message: string) =>
    moveTask(task, { category: "someday", day: today }, patch, BACK_TO_SOMEDAY, message);
  const doToday = (task: Task) =>
    moveFromSomeday(task, { kind: "today", do_date: today }, `「${task.title}」を今日のタスクに移しました`);
  const scheduleSomeday = (task: Task, mode: ScheduleMode, day: Ymd, time: string | null) =>
    mode === "do"
      ? moveFromSomeday(task, { kind: "today", do_date: day }, `「${task.title}」を${formatMd(day)}にやるタスクにしました`)
      : moveFromSomeday(
          task,
          { kind: "deadline", due_date: day, due_time: time ? `${time}:00` : null },
          `「${task.title}」を${formatMd(day)}までの締め切りにしました`,
        );

  // ---- 追加・編集 ----
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const closeEditor = useCallback(() => setEditing(null), []);

  const saveTask = async (input: TaskInput, id?: string) => {
    const t = id ? await updateTask(id, input) : await createTask(input);
    putTask(t);
  };
  const saveEvent = async (input: EventInput, id?: string) => {
    const e = id ? await updateEvent(id, input) : await createEvent(input);
    putEvent(e);
  };
  // 繰り返しの予定の1回だけを休みにする（「元に戻す」で休みを取り消す）
  const skipOccurrence = async (event: ScheduleEvent, day: Ymd) => {
    const skips = event.repeat_skips ?? [];
    putEvent(await updateEvent(event.id, { repeat_skips: [...skips.filter((d) => d !== day), day] }));
    pushToast(`「${event.title}」の${formatMd(day)}を休みにしました`, async () => {
      try {
        putEvent(await updateEvent(event.id, { repeat_skips: skips.filter((d) => d !== day) }));
      } catch (e) {
        fail(e);
      }
    });
  };
  const removeEditing = async () => {
    if (!editing) return;
    if (editing.mode === "edit-task") {
      await deleteTask(editing.task.id);
      dropTask(editing.task.id);
    } else if (editing.mode === "edit-event") {
      await deleteEvent(editing.event.id);
      dropEvent(editing.event.id);
    }
  };

  const handlers: DayHandlers = {
    onAdd: (category) => setEditing({ mode: "create", category, defaultDate: date }),
    onEditTask: (task) => setEditing({ mode: "edit-task", task }),
    // 繰り返しの回を押したときは、1回目（DBの行そのもの）を開き、押した回の日を覚えておく
    onEditEvent: (event) => {
      const base = data?.events.find((x) => x.id === event.id) ?? event;
      setEditing({ mode: "edit-event", event: base, occurrence: event.occurrence });
    },
    onComplete: (category, task) => complete(category, task, date),
    onUncomplete: (category, task) => uncomplete(category, task, date),
    onPostpone: (task) => postpone(task, date),
  };

  // ---- 移動 ----
  const move = (dir: 1 | -1) =>
    setDate((d) => {
      if (view === "day") return addDays(d, dir);
      if (view === "week") return addDays(d, 7 * dir);
      // 月を変えたら、今月なら今日、ほかの月は1日を選ぶ
      const first = addMonths(d, dir);
      return first.slice(0, 7) === today.slice(0, 7) ? today : first;
    });
  // スマホの横スワイプで前後の日・月へ（週は週の中を横スクロールで見るので付けない）
  const swipeOn = view === "month" || (view === "day" && mobileTab !== "someday");
  const swipeRef = useSwipe<HTMLDivElement>(swipeOn, move);
  // 週・月の表示から、その日に追加する（まず予定として開き、編集画面で種類を変えられる）
  const addOnDay = (day: Ymd) => setEditing({ mode: "create", category: "event", defaultDate: day });
  // 右下の「＋」と n キー: 日の表示（スマホ）はいま開いている区分に、ほかは表示中の日に予定として追加
  const addNew = () =>
    view === "day" && !window.matchMedia("(min-width: 768px)").matches
      ? setEditing({ mode: "create", category: mobileTab, defaultDate: mobileTab === "someday" ? today : date })
      : addOnDay(date);

  // ---- キーボード操作（PC。一覧は keyboard-help.tsx） ----
  const [helpOpen, setHelpOpen] = useState(false);
  const keyActions = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyActions.current = (e) => {
      if (e.key === "?") {
        e.preventDefault();
        setHelpOpen((o) => !o);
        return;
      }
      const go: Record<string, () => void> = {
        ArrowLeft: () => move(-1),
        ArrowRight: () => move(1),
        t: () => setDate(today),
        d: () => setView("day"),
        w: () => setView("week"),
        m: () => setView("month"),
        n: () => addNew(),
      };
      const action = go[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!action) return;
      e.preventDefault();
      setHelpOpen(false);
      action();
    };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // 文字を打っている・ほかのキーと組み合わせ・編集画面や確認が開いているときは何もしない
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || t.closest("input, textarea, select"))) return;
      if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
      keyActions.current(e);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openDay = (day: Ymd) => {
    setDate(day);
    setView("day");
    setSomedayOverlayOpen(false);
  };

  const label =
    view === "day"
      ? date === today
        ? `今日 ${formatMd(date)}`
        : formatMd(date)
      : view === "week"
        ? `${formatMd(week[0], false)}〜${formatMd(week[6], false)}`
        : formatYm(date);
  const showsToday = today >= from && today <= to && (view !== "month" || date.slice(0, 7) === today.slice(0, 7));

  const sections = data ? selectDay(data, date, today) : null;
  const someday = data ? selectSomeday(data, today) : null;
  const somedayIsOpen = view === "day" ? somedayDayOpen : somedayOverlayOpen;
  const somedayPanel = (className?: string, collapsible = false) =>
    someday && (
      <SomedayPanel
        tasks={someday}
        today={today}
        leaving={leaving}
        className={className}
        onAdd={() => setEditing({ mode: "create", category: "someday", defaultDate: today })}
        onEdit={handlers.onEditTask}
        onComplete={(t) => complete("someday", t, today)}
        onUncomplete={(t) => uncomplete("someday", t, today)}
        onDoToday={doToday}
        onSchedule={scheduleSomeday}
        onCollapse={collapsible ? () => setSomedayOpen(false) : undefined}
      />
    );

  return (
    // overflow-x-clip: スワイプで画面を横へ送り出すとき、はみ出した分で横スクロールが出ないように
    <div style={colorVars(initialColors)} className="min-h-svh overflow-x-clip">
      <header className="sticky top-0 z-30 bg-board/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-3 py-2">
          <h1 className="mr-2 text-base font-bold">スケジュール</h1>

          <div className="flex rounded-md bg-foreground/[0.07] p-0.5 text-sm" role="tablist" aria-label="表示の切り替え">
            {(
              [
                ["day", "日"],
                ["week", "週"],
                ["month", "月"],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={view === v}
                onClick={() => {
                  setView(v);
                  setSomedayOverlayOpen(false);
                  if (v === "day") setDate(today);
                }}
                className={cn(
                  "h-11 min-w-11 rounded px-3.5 md:h-8 md:min-w-0",
                  view === v ? "bg-background font-semibold shadow-sm dark:bg-foreground/20" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {l}
              </button>
            ))}
          </div>

          <div className="ml-auto flex items-center gap-1">
            {view === "day" && (
              <div className="mr-1 hidden rounded-md bg-foreground/[0.07] p-0.5 md:flex" role="group" aria-label="配置">
                <button
                  type="button"
                  onClick={() => changeLayout("grid")}
                  aria-pressed={layout === "grid"}
                  className={cn("flex h-8 items-center gap-1 rounded px-2 text-sm", layout === "grid" ? "bg-background font-semibold shadow-sm dark:bg-foreground/20" : "text-muted-foreground hover:text-foreground")}
                >
                  <Grid2x2 className="h-4 w-4" />
                  2×2
                </button>
                <button
                  type="button"
                  onClick={() => changeLayout("columns")}
                  aria-pressed={layout === "columns"}
                  className={cn("flex h-8 items-center gap-1 rounded px-2 text-sm", layout === "columns" ? "bg-background font-semibold shadow-sm dark:bg-foreground/20" : "text-muted-foreground hover:text-foreground")}
                >
                  <Columns4 className="h-4 w-4" />
                  4列
                </button>
              </div>
            )}
            {/* 解いた問題の登録は復習アプリで行う（次の復習日の計算は復習アプリにしかないため）。開くと入力欄にすぐ書ける。
                スマホは見出しを1段に収めるためアイコンだけ */}
            <a
              href={studyAddUrl()}
              target="_blank"
              rel="noopener"
              className="inline-flex h-11 items-center gap-1.5 rounded-md px-2.5 text-sm text-muted-foreground hover:bg-foreground/5 hover:text-foreground md:h-9"
              aria-label="解いた問題を登録（復習アプリを開く）"
              title="復習アプリで、解いた問題を登録する"
            >
              <NotebookPen className="h-5 w-5" />
              <span className="hidden sm:inline">解いた問題を登録</span>
            </a>
            <KeyboardHelp open={helpOpen} onOpenChange={setHelpOpen} />
            <Link href="/settings" className="grid h-11 w-11 place-items-center rounded-md hover:bg-foreground/5 md:h-9 md:w-9" aria-label="設定">
              <Settings className="h-5 w-5" />
            </Link>
          </div>

          <div className="flex w-full items-center gap-1">
            <button type="button" onClick={() => move(-1)} className="grid h-11 w-11 place-items-center rounded-md hover:bg-foreground/5 md:h-9 md:w-9" aria-label="前へ">
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => move(1)} className="grid h-11 w-11 place-items-center rounded-md hover:bg-foreground/5 md:h-9 md:w-9" aria-label="次へ">
              <ChevronRight className="h-5 w-5" />
            </button>
            {view === "day" ? (
              <span className="ml-1 flex items-baseline gap-2">
                <span className="text-sm font-medium text-muted-foreground">
                  {Number(date.slice(5, 7))}月
                </span>
                <span className="text-3xl font-bold leading-none tabular-nums">{Number(date.slice(8))}</span>
                <span className="font-bold">{WEEKDAY_LABELS[weekdayOf(date)]}曜日</span>
                {date === today && (
                  <span className="rounded-sm bg-foreground px-1.5 py-0.5 text-xs font-bold text-background">今日</span>
                )}
                {holidayName(date) && (
                  <span className="text-sm font-bold text-[color:var(--holiday)]">{holidayName(date)}</span>
                )}
              </span>
            ) : (
              <span className="ml-1 text-lg font-bold">{label}</span>
            )}
            {!showsToday && (
              <button type="button" onClick={() => setDate(today)} className="ml-2 h-11 rounded bg-background px-3 text-xs shadow-sm hover:bg-background/70 md:h-8 md:px-2.5">
                今日に戻る
              </button>
            )}
            {/* 月表示に出す区分。PC はカレンダーを高く使えるよう、この行に並べる（スマホは月表示の上） */}
            {view === "month" && (
              <CategoryToggles
                selected={monthCategories}
                onToggle={toggleMonth}
                className="ml-auto hidden md:flex"
              />
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-3 pb-40 pt-3 md:px-5 md:pb-10 md:pt-4">
        {error && (
          <div role="alert" className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-[color:var(--c-overdue)] p-3 text-sm text-[color:var(--c-overdue)]">
            <span className="min-w-0 flex-1 basis-60">{error}</span>
            <span className="-my-2 ml-auto flex">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  loadRef.current();
                }}
                className="h-11 rounded px-3 font-semibold underline md:h-8"
              >
                再読み込み
              </button>
              <button type="button" onClick={() => setError(null)} className="h-11 rounded px-3 underline md:h-8">
                閉じる
              </button>
            </span>
          </div>
        )}
        {loading && (
          <p role="status" className="pointer-events-none fixed left-1/2 top-28 z-40 -translate-x-1/2 rounded-full bg-foreground px-3 py-1 text-xs text-background shadow">
            読み込み中…
          </p>
        )}

        <div className="flex items-start gap-6">
        <div
          ref={swipeRef}
          aria-busy={loading}
          className={cn("min-w-0 flex-1 transition-opacity", swipeOn && "touch-pan-y touch-pinch-zoom", loading && "opacity-40")}
        >
        {/* スマホで「いつか」タブを選んだとき */}
        {view === "day" && mobileTab === "someday" && somedayPanel("flex md:hidden")}
        {!data ? (
          !error && <p className="py-10 text-center text-sm text-muted-foreground">読み込み中…</p>
        ) : view === "day" && sections ? (
          <DayView
            sections={sections}
            day={date}
            today={today}
            now={now}
            layout={layout}
            mobileTab={mobileTab}
            leaving={leaving}
            handlers={handlers}
          />
        ) : view === "week" ? (
          <WeekView
            days={week}
            data={data}
            today={today}
            now={now}
            onOpenDay={openDay}
            onAdd={addOnDay}
            onEditTask={handlers.onEditTask}
            onEditEvent={handlers.onEditEvent}
            onMoveTask={dragTask}
            onMoveEvent={dragEvent}
          />
        ) : (
          <MonthView
            weeks={grid}
            month={date}
            data={data}
            today={today}
            now={now}
            categories={monthCategories}
            onToggleCategory={toggleMonth}
            selected={date}
            onSelect={setDate}
            onOpenDay={openDay}
            onAdd={addOnDay}
            leaving={leaving}
            handlers={handlers}
          />
        )}
        </div>
        {/* PCの「いつかやる」欄: 今日の表示で開いているときは横の列 */}
        {view === "day" && somedayDayOpen && (
          <aside className="sticky top-28 hidden w-80 shrink-0 md:block">
            {somedayPanel(undefined, true)}
          </aside>
        )}
        </div>
      </main>

      {/* 週・月の表示で開いたときは、カレンダーの上に右からかぶせる */}
      {view !== "day" && somedayOverlayOpen && (
        <aside className="fixed inset-y-0 right-0 z-40 hidden w-80 overflow-y-auto bg-board p-4 shadow-[-12px_0_24px_-12px_rgb(0_0_0/0.3)] md:block">
          {somedayPanel(undefined, true)}
        </aside>
      )}

      {/* 閉じているときは、右端に細いつまみだけ出す */}
      {!somedayIsOpen && (
        <button
          type="button"
          onClick={() => setSomedayOpen(true)}
          className="note fixed right-0 top-28 z-30 hidden flex-col items-center gap-1.5 !rounded-r-none px-1.5 py-3 text-sm font-medium hover:brightness-95 md:flex"
          style={{ "--note-color": cssVar("someday") } as React.CSSProperties}
          aria-label={`いつかやるを開く（${someday?.active.length ?? 0}件）`}
          title="日付の決まっていないタスクを開く"
        >
          <Inbox className="note-ink h-4 w-4" />
          <span style={{ writingMode: "vertical-rl" }}>いつかやる</span>
          <span
            className="grid h-5 min-w-5 place-items-center rounded-full px-1 text-xs font-semibold text-white tabular-nums"
            style={{ background: cssVar("someday") }}
          >
            {someday?.active.length ?? 0}
          </span>
        </button>
      )}

      {/* 追加ボタン: 親指の届く右下。今日の表示（スマホ）はいま開いている区分に、週・月は表示中の日に予定として追加（種類は編集画面で変えられる） */}
      <button
        type="button"
        onClick={addNew}
        className={cn(
          "fixed right-4 z-30 grid h-14 w-14 place-items-center rounded-full bg-foreground text-background shadow-lg active:scale-95 md:right-6",
          view === "day" && "md:hidden",
        )}
        style={{ bottom: view === "day" ? "calc(env(safe-area-inset-bottom) + 4.75rem)" : "calc(env(safe-area-inset-bottom) + 1.25rem)" }}
        aria-label={view === "day" ? `${CATEGORY_LABELS[mobileTab]}を追加` : "追加"}
      >
        <Plus className="h-6 w-6" strokeWidth={2.5} />
      </button>

      {/* スマホの下部タブ（今日の表示のときだけ） */}
      {view === "day" && (
        <nav
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 gap-1 bg-board/95 px-1 pt-1 shadow-[0_-6px_12px_-8px_rgb(0_0_0/0.25)] backdrop-blur md:hidden"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
          aria-label="区分"
        >
          {(["today", "event", "routine", "deadline", "someday"] as Category[]).map((c) => {
            const count = !sections || !someday
              ? 0
              : c === "event"
                ? sections.event.length
                : c === "someday"
                  ? someday.active.length
                  : sections[c].active.length + (c === "today" ? sections.review.length : 0);
            const active = mobileTab === c;
            return (
              <button
                key={c}
                type="button"
                onClick={() => setMobileTab(c)}
                aria-current={active}
                className={cn("flex h-14 flex-col items-center justify-center gap-0.5 text-xs", active ? "note note-ink font-bold" : "rounded text-muted-foreground")}
                style={{ "--note-color": cssVar(c) } as React.CSSProperties}
              >
                <span className="flex items-center gap-1">
                  <span className="h-2 w-2 rounded-full" style={{ background: cssVar(c) }} />
                  {TAB_LABELS[c]}
                </span>
                <span className="tabular-nums">{count}</span>
              </button>
            );
          })}
        </nav>
      )}

      <Toasts toasts={toasts} onDismiss={dismissToast} />

      {editing && (
        <Editor
          key={JSON.stringify(editing)}
          target={editing}
          today={today}
          now={now}
          onClose={closeEditor}
          onSaveTask={saveTask}
          onSaveEvent={saveEvent}
          onDelete={removeEditing}
          onSkip={(day) => (editing.mode === "edit-event" ? skipOccurrence(editing.event, day) : Promise.resolve())}
        />
      )}
    </div>
  );
}
