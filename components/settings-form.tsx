"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Check } from "lucide-react";
import { COLOR_CHOICES, DEFAULT_COLORS, OVERDUE_COLOR, colorVars } from "@/lib/colors";
import { saveColors } from "@/lib/data";
import { CATEGORIES, CATEGORY_LABELS, type Colors } from "@/lib/types";
import { ThemeSelect } from "@/components/theme-select";

export function SettingsForm({ userId, initialColors }: { userId: string; initialColors: Colors }) {
  const router = useRouter();
  const [colors, setColors] = useState<Colors>(initialColors);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setStatus("saving");
    setError(null);
    try {
      await saveColors(userId, colors);
      setStatus("saved");
      router.refresh();
    } catch (e) {
      setStatus("error");
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <div style={colorVars(colors)} className="mx-auto min-h-svh max-w-2xl px-4 py-4">
      <div className="mb-4 flex items-center gap-2">
        <Link href="/" className="grid h-9 w-9 place-items-center rounded-md hover:bg-foreground/5" aria-label="戻る">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <h1 className="text-lg font-bold">設定</h1>
      </div>

      <h2 className="mb-1 font-semibold">画面の明るさ</h2>
      <p className="mb-3 text-sm text-muted-foreground">この端末だけに保存されます。</p>
      <div className="mb-8">
        <ThemeSelect />
      </div>

      <h2 className="mb-1 font-semibold">区分ごとの色</h2>
      <p className="mb-4 text-sm text-muted-foreground">
        アカウントに保存されるので、ほかの端末でも同じ色になります。赤は期限切れ専用のため選べません。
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
                      setColors((prev) => ({ ...prev, [c]: choice.value }));
                      setStatus("idle");
                    }}
                    className="grid h-9 w-9 place-items-center rounded-full ring-offset-2 ring-offset-background transition-shadow"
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
          onClick={() => {
            setColors(DEFAULT_COLORS);
            setStatus("idle");
          }}
          className="h-10 rounded-md border px-4 text-sm hover:bg-foreground/5"
        >
          初期色に戻す
        </button>
        <button
          type="button"
          onClick={save}
          disabled={status === "saving"}
          className="h-10 rounded-md bg-foreground px-5 text-sm font-semibold text-background disabled:opacity-50"
        >
          {status === "saving" ? "保存中…" : "保存"}
        </button>
        {status === "saved" && <span className="text-sm">保存しました</span>}
        {status === "error" && <span className="text-sm text-[color:var(--c-overdue)]">保存できませんでした: {error}</span>}
      </div>
    </div>
  );
}
