/**
 * 復習アプリ(study-scheduler)との連携。画面やDBに依存しない純粋な関数。
 *
 * 復習アプリは同じ Supabase プロジェクトに study_ 付きの表を持ち、ログインも共有している。
 * ここでは、復習(FSRSで決まった復習日)を「今日のタスク」の欄やカレンダーに
 * 並べるための計算だけをする。今日の欄には遅れている分も出し、先の日にはその日が復習日のものを出す。評価(× △ ○ ◎)は復習アプリで付けるので、
 * こちらでは完了にできない。行を押すとその問題の画面を復習アプリで開く。
 */
import { addDays, diffDays, toJst, type Ymd } from "./date.ts";
import type { StudyReview } from "./types.ts";

/** 復習アプリの場所。別の場所で動かすときは NEXT_PUBLIC_STUDY_APP_URL で変える */
export const STUDY_APP_URL = (
  process.env.NEXT_PUBLIC_STUDY_APP_URL || "https://study-scheduler-lemon.vercel.app"
).replace(/\/$/, "");

/** 解いた問題を登録する画面(復習アプリのホーム。add=1 で入力欄にすぐ書ける状態で開く) */
export function studyAddUrl(): string {
  return `${STUDY_APP_URL}/?add=1`;
}

/** その問題の画面(評価ボタンがある)の URL */
export function studyItemUrl(id: string): string {
  return `${STUDY_APP_URL}/items/${encodeURIComponent(id)}`;
}

/**
 * 復習アプリは1日の区切りを午前4時にしている(深夜に解いた分を前日に数えるため)。
 * 復習日の時刻から4時間戻して日本時間の日付を取ると、復習アプリの「その日」になる。
 */
const STUDY_DAY_START_HOUR = 4;

export function studyDayOf(dueIso: string): Ymd {
  return toJst(new Date(new Date(dueIso).getTime() - STUDY_DAY_START_HOUR * 3600_000)).date;
}

/** day の分までの復習を取るときの上限(この時刻より前が期日のもの)。day の翌日 4:00(日本時間) */
export function studyDueCutoffIso(day: Ymd): string {
  const [y, m, d] = addDays(day, 1).split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, STUDY_DAY_START_HOUR - 9)).toISOString();
}

/**
 * その日に出す復習。遅れているもの(古い順)が先。
 * - 過去の日: 出さない(やらなかった分は遅れとして今日に出る)
 * - 今日: withOverdue なら遅れている分も含める(日の表示)。週・月のマスでは今日が復習日のものだけ
 * - 先の日: その日が復習日のもの(今日の評価で、あとから増えることはある)
 */
export function selectStudyReviews(
  reviews: StudyReview[] | undefined,
  day: Ymd,
  today: Ymd,
  withOverdue = true,
): StudyReview[] {
  if (day < today) return [];
  return (reviews ?? [])
    .filter((r) => (day === today && withOverdue ? r.dueDay <= today : r.dueDay === day))
    .sort((a, b) => (a.dueDay < b.dueDay ? -1 : a.dueDay > b.dueDay ? 1 : a.title.localeCompare(b.title, "ja")));
}

/** 遅れている復習の数(週・月の今日のマスに、問題名の代わりに件数だけ出す) */
export function countOverdueStudyReviews(reviews: StudyReview[] | undefined, today: Ymd): number {
  return (reviews ?? []).filter((r) => r.dueDay < today).length;
}

/** 「3日遅れ」。遅れていなければ null */
export function studyOverdueLabel(r: StudyReview, today: Ymd): string | null {
  const days = diffDays(r.dueDay, today);
  return days > 0 ? `${days}日遅れ` : null;
}
