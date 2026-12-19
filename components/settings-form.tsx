"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import { COLOR_CHOICES, DEFAULT_COLORS, OVERDUE_COLOR, colorVars } from "@/lib/colors";
import { saveColors } from "@/lib/data";
import { CATEGORIES, CATEGORY_LABELS, type Colors } from "@/lib/types";
import { ThemeSelect } from "@/components/theme-select";
import { ROW_LIMIT_CHOICES, saveRowLimit, useRowLimit } from "@/lib/row-limit";
import { createClient } from "@/lib/supabase/client";
import { clearCachedPages } from "@/components/service-worker";
import { cn } from "@/lib/utils";
import { useConfirm } from "@/components/ui/confirm-dialog";

export function SettingsForm({ userId, initialColors }: { userId: string; initialColors: Colors }) {
  const router = useRouter();
  const [colors, setColors] = useState<Colors>(initialColors);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const rowLimit = useRowLimit();

  // 色は押した時点で保存する（明るさや月表示の区分と同じ動き）。
  // 続けて押したときは最後の分だけを反映し、失敗したら最後に保存できた色に戻す
  const saveSeq = useRef(0);
  const savedColors = useRef(initialColors);
  const changeColors = (next: Colors) => {
    setColors(next);
    setStatus("saving");
    setError(null);
    const seq = ++saveSeq.current;
    saveColors(userId, next).then(
      () => {
        if (seq !== saveSeq.current) return;
        savedColors.current = next;
        setStatus("saved");
        router.refresh();
      },
      (e) => {
        if (seq !== saveSeq.current) return;
        setColors(savedColors.current);
        setStatus("error");
        setError(e instanceof Error ? e.message : String(e));
      },
    );
  };

  const [confirm, confirmDialog] = useConfirm();

  const logout = async () => {
    if (!(await confirm({ title: "ログアウトしますか？", confirmLabel: "ログアウト" }))) return;
    await createClient().auth.signOut();
    // 端末に残した画面（自分の予定が入っている）も消す
    await clearCachedPages();
    router.push("/auth/login");
    router.refresh();
  };

  return (
    <div className="mx-auto min-h-svh max-w-2xl px-4 py-4"
      style={{ ...colorVars(colors), paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
    >
      {confirmDialog}
      <div className="mb-4 flex items-center gap-2">
        <Link href="/" className="-ml-2 grid h-11 w-11 place-items-center rounded-md hover:bg-foreground/5 md:h-9 md:w-9" aria-label="戻る">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-lg font-bold">設定</h1>
      </div>

      <h2 className="mb-1 font-semibold">画面の明るさ</h2>
      <p className="mb-3 text-sm text-muted-foreground">この端末だけに保存されます。</p>
      <div className="mb-8">
        <ThemeSelect />
      </div>

      <h2 className="mb-1 font-semibold">今日の表示で出す件数</h2>
      <p className="mb-3 text-sm text-muted-foreground">
        1つの区分に最初から出す数です。超えた分は区分の下の「すべて表示」で開けます。この端末だけに保存されます。
      </p>
      <div className="mb-8 flex flex-wrap gap-2" role="radiogroup" aria-label="今日の表示で出す件数">
        {ROW_LIMIT_CHOICES.map((c) => (
          <button
            key={c.value}
            type="button"
            role="radio"
            aria-checked={rowLimit === c.value}
            onClick={() => saveRowLimit(c.value)}
            className={cn(
              "inline-flex h-11 items-center rounded-md border px-4 text-sm md:h-10",
              rowLimit === c.value ? "border-foreground bg-foreground font-semibold text-background" : "bg-background hover:bg-foreground/5",
            )}
          >
            {c.label}
          </button>
        ))}
      </div>

      <h2 className="mb-1 font-semibold">区分ごとの色</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        押すとすぐに保存されます。アカウントに保存されるので、ほかの端末でも同じ色になります。赤は期限切れ専用のため選べません。
      </p>
      <div className="flex flex-col gap-5">
        {CATEGORIES.map((c) => (
          <div key={c}>
            <div
              className="mb-2 flex items-center gap-2 rounded-md border-l-4 px-3 py-2"
              style={{
                borderLeftColor: colors[c],
                background: `color-mix(in srgb, ${colors[c]} 12%, transparent)`,
              }}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: colors[c] }} />
              <span className="font-semibold" style={{ color: `color-mix(in srgb, ${colors[c]} 70%, hsl(var(--foreground)))` }}>
                {CATEGORY_LABELS[c]}
              </span>
            </div>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={`${CATEGORY_LABELS[c]}の色`}>
              {COLOR_CHOICES.map((choice) => {
                const selected = colors[c] === choice.value;
                return (
                  <button
                    key={choice.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={choice.name}
                    title={choice.name}
                    onClick={() => {
                      if (!selected) changeColors({ ...colors, [c]: choice.value });
                    }}
                    className="grid h-11 w-11 place-items-center md:h-9 md:w-9 rounded-full ring-offset-2 ring-offset-background transition-shadow"
                    style={{ background: choice.value, boxShadow: selected ? `0 0 0 2px hsl(var(--background)), 0 0 0 4px ${choice.value}` : undefined }}
                  >
                    {selected && <Check className="h-4 w-4 text-white" strokeWidth={3} />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: OVERDUE_COLOR }} />
          期限切れ（固定）
        </div>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => changeColors(DEFAULT_COLORS)}
          className="h-11 rounded-md border px-4 text-sm hover:bg-foreground/5 md:h-10"
        >
          初期色に戻す
        </button>
        <span className="text-sm" role="status">
          {status === "saving" && <span className="text-muted-foreground">保存中…</span>}
          {status === "saved" && "保存しました"}
          {status === "error" && <span className="text-[color:var(--c-overdue)]">保存できませんでした: {error}</span>}
        </span>
      </div>

      {/* 上の画面にあると押し間違えやすいので、ここに置く */}
      <div className="mt-12 border-t pt-6 text-center">
        <button
          type="button"
          onClick={logout}
          className="h-11 rounded-md border px-5 text-sm text-muted-foreground hover:bg-foreground/5 hover:text-foreground md:h-10"
        >
          ログアウト
        </button>
      </div>
    </div>
  );
}
