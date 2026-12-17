import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveColors } from "@/lib/colors";
import { resolveMonthCategories } from "@/lib/settings";
import { hasEnvVars } from "@/lib/utils";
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
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) redirect("/auth/login");

  // 色と月表示の設定（行がなければ初期値）。
  // 列を名指しせず * で読むのは、月表示の列を足すSQLがまだでも色の設定を読めるようにするため
  const { data: settings } = await supabase.from("user_settings").select("*").maybeSingle();

  return (
    <Dashboard
      userId={data.claims.sub}
      initialColors={resolveColors(settings?.colors)}
      initialMonthCategories={resolveMonthCategories(settings?.month_categories)}
    />
  );
}
