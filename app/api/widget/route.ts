import { fetchSchedule } from "@/lib/data";
import { addDays, todayJst } from "@/lib/date";
import { OVERDUE_COLOR, resolveColors } from "@/lib/colors";
import { userClient, verifyToken } from "@/lib/mcp/auth";
import { buildWidgetData } from "@/lib/widget";

/**
 * iPhone ウィジェット（Scriptable）用: 今日（?day=tomorrow なら明日）の4区分を JSON で返す。
 * Supabase のログインのトークン（Authorization: Bearer）で本人を確かめ、そのユーザーとして読む（RLS が効く）。
 */
export async function GET(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  const auth = await verifyToken(req, token);
  if (!auth) {
    return Response.json({ error: "ログインが必要です" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  }
  try {
    const db = userClient(auth.token);
    const today = todayJst();
    const day = new URL(req.url).searchParams.get("day") === "tomorrow" ? addDays(today, 1) : today;
    const [data, settings] = await Promise.all([
      fetchSchedule(today, day, db),
      db.from("user_settings").select("colors").maybeSingle(),
    ]);
    const body = buildWidgetData(data, resolveColors(settings.data?.colors), OVERDUE_COLOR, today, new Date(), day);
    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "読み込みに失敗しました" }, { status: 500, headers: { "Cache-Control": "no-store" } });
  }
}
