import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveColors } from "@/lib/colors";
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

  // 色の設定（行がなければ初期色）
  const { data: settings } = await supabase.from("user_settings").select("colors").maybeSingle();

  return <Dashboard initialColors={resolveColors(settings?.colors)} />;
}
