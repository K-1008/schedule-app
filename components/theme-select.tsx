"use client";

import { useEffect, useState } from "react";
import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";
import { cn } from "@/lib/utils";

const CHOICES = [
  { value: "system", label: "端末に合わせる", Icon: Monitor },
  { value: "light", label: "ライト", Icon: Sun },
  { value: "dark", label: "ダーク", Icon: Moon },
] as const;

/** 画面の明るさ。端末ごとにブラウザへ保存される（next-themes） */
export function ThemeSelect() {
  const { theme, setTheme } = useTheme();
  // 保存した値はブラウザでしか分からないので、読み込み後に表示する
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const current = mounted ? (theme ?? "system") : null;

  return (
    <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="画面の明るさ">
      {CHOICES.map(({ value, label, Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={current === value}
          onClick={() => setTheme(value)}
          className={cn(
            "inline-flex h-10 items-center gap-1.5 rounded-md border px-3 text-sm",
            current === value ? "border-foreground bg-foreground font-semibold text-background" : "bg-background hover:bg-foreground/5",
          )}
        >
          <Icon className="h-4 w-4" />
          {label}
        </button>
      ))}
    </div>
  );
}
