import type { CSSProperties } from "react";
import type { Category, Colors } from "./types";

/** 初期色: 今日のタスク紫・今日の予定緑・定期タスクオレンジ・締め切り青・いつかやるグレー */
export const DEFAULT_COLORS: Colors = {
  today: "#8b5cf6",
  event: "#22c55e",
  routine: "#f97316",
  deadline: "#3b82f6",
  someday: "#64748b",
};

/** 期限切れ専用の赤（区分の色には使わない） */
export const OVERDUE_COLOR = "#dc2626";

/** 設定画面で選べる色（赤系は期限切れ専用なので含めない） */
export const COLOR_CHOICES: { value: string; name: string }[] = [
  { value: "#8b5cf6", name: "紫" },
  { value: "#a855f7", name: "すみれ" },
  { value: "#6366f1", name: "藍" },
  { value: "#3b82f6", name: "青" },
  { value: "#0ea5e9", name: "空" },
  { value: "#06b6d4", name: "水色" },
  { value: "#14b8a6", name: "青緑" },
  { value: "#22c55e", name: "緑" },
  { value: "#84cc16", name: "黄緑" },
  { value: "#eab308", name: "黄" },
  { value: "#f59e0b", name: "山吹" },
  { value: "#f97316", name: "オレンジ" },
  { value: "#d946ef", name: "マゼンタ" },
  { value: "#a16207", name: "茶" },
  { value: "#64748b", name: "グレー" },
];

const ALLOWED = new Set(COLOR_CHOICES.map((c) => c.value));

/** 予定だけの色として使ってよい値か（選択肢の色だけ。style に入れるので形も縛る） */
export function isEventColor(v: unknown): v is string {
  return typeof v === "string" && ALLOWED.has(v.toLowerCase());
}

/** 予定を描く色: 予定だけの色があればそれ、なければ「予定」の区分の色（CSS変数） */
export function eventColor(e: { color?: string | null }): string {
  return isEventColor(e.color) ? e.color.toLowerCase() : cssVar("event");
}

/** DBの値を検証して初期色と合成する（不正な値や赤は初期色に戻す） */
export function resolveColors(stored: unknown): Colors {
  const result: Colors = { ...DEFAULT_COLORS };
  if (stored && typeof stored === "object") {
    for (const key of Object.keys(DEFAULT_COLORS) as Category[]) {
      const v = (stored as Record<string, unknown>)[key];
      if (typeof v === "string" && ALLOWED.has(v.toLowerCase())) {
        result[key] = v.toLowerCase();
      }
    }
  }
  return result;
}

/** 色をCSS変数にする（--c-today など）。ルート要素の style に渡す */
export function colorVars(colors: Colors): CSSProperties {
  return {
    "--c-today": colors.today,
    "--c-event": colors.event,
    "--c-routine": colors.routine,
    "--c-deadline": colors.deadline,
    "--c-someday": colors.someday,
    "--c-overdue": OVERDUE_COLOR,
  } as CSSProperties;
}

export function cssVar(category: Category): string {
  return `var(--c-${category})`;
}
