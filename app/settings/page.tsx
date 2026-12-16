import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveColors } from "@/lib/colors";
import { SettingsForm } from "@/components/settings-form";

export default function SettingsPage() {
  return (
    <Suspense fallback={<p className="py-10 text-center text-sm text-muted-foreground">読み込み中…</p>}>
      <SettingsLoader />
    </Suspense>
  );
}

async function SettingsLoader() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/auth/login");

  const { data: settings } = await supabase.from("user_settings").select("colors").maybeSingle();

  return <SettingsForm userId={userId} initialColors={resolveColors(settings?.colors)} />;
}
