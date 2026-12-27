import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveColors } from "@/lib/colors";
import { resolveMonthCategories } from "@/lib/settings";
import { hasEnvVars } from "@/lib/utils";
import { fetchSchedule } from "@/lib/data";
import { cookies } from "next/headers";
import { todayJst } from "@/lib/date";
import { fetchRange, parseView, VIEW_COOKIE } from "@/lib/view";
import { Dashboard } from "@/components/schedule/dashboard";

export default async function Home() {
  if (!hasEnvVars) {
    return (
      <main className="mx-auto max-w-lg p-6 text-sm leading-relaxed">
        <h1 className="mb-2 text-lg font-bold">Supabaseの設定がまだです</h1>
        <p>
          <code>.env.example</code> を <code>.env.local</code> にコピーし、
          <code>NEXT_PUBLIC_SUPABASE_URL</code> と <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code>
          を入れてから、<code>npm run dev</code> を起動し直してください。
        </p>
      </main>
    );
  }

  return (
    <Suspense fallback={<Loading />}>
      <DashboardLoader />
    </Suspense>
  );
}

function Loading() {
  return <p className="py-10 text-center text-sm text-muted-foreground">読み込み中…</p>;
}

async function DashboardLoader() {
  const supabase = await createClient();
  const today = todayJst();
  // 最後に選んだ表示（日・週・月）で始める。その表示の分を先に取る
  const view = parseView((await cookies()).get(VIEW_COOKIE)?.value);
  const [from, to] = fetchRange(view, today);
  // ログインの確認・設定・今日のデータを同時に取る（順に待つと、そのぶん往復が増えて遅くなる）。
  // 設定とデータは RLS で本人の行だけなので、ログインの確認と並べてよい（未ログインなら空で、すぐ下で移動する）
  const [{ data }, { data: settings }, initialData] = await Promise.all([
    supabase.auth.getClaims(),
    // 列を名指しせず * で読むのは、月表示の列を足すSQLがまだでも色の設定を読めるようにするため
    supabase.from("user_settings").select("*").maybeSingle(),
    // 最初に開く表示の分（Dashboard が取りに行く期間と同じ）。
    // 画面が出てからスマホが取りに行くのを省く。失敗したら画面側で取り直す
    fetchSchedule(from, to, supabase).catch(() => null),
  ]);
  if (!data?.claims?.sub) redirect("/auth/login");
  const initialAt = Date.now();

  return (
    <Dashboard
      userId={data.claims.sub}
      initialColors={resolveColors(settings?.colors)}
      initialMonthCategories={resolveMonthCategories(settings?.month_categories)}
      initialDay={today}
      initialView={view}
      initialData={initialData}
      initialAt={initialAt}
    />
  );
}
