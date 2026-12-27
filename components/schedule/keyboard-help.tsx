"use client";

import { useEffect, useRef } from "react";
import { Keyboard } from "lucide-react";

/** PC のキーボード操作（dashboard.tsx の keydown と同じ内容） */
const SHORTCUTS: [string[], string][] = [
  [["←", "→"], "前後の日・週・月"],
  [["t"], "今日に戻る"],
  [["d", "w", "m"], "日・週・月の切り替え"],
  [["n"], "新しく追加"],
  [["Esc"], "窓や編集画面を閉じる"],
  [["?"], "この一覧を開く・閉じる"],
];

/**
 * 上部の設定の左に置く、目立たないキーボードの印（PC だけ）。押すか「?」キーで操作の一覧を出す。
 * 開閉は親が持つ（「?」キーでも開け閉めするため）
 */
export function KeyboardHelp({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const changeRef = useRef(onOpenChange);
  useEffect(() => {
    changeRef.current = onOpenChange;
  });
  // 外を押す・Escape で閉じる
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) changeRef.current(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") changeRef.current(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative hidden md:block">
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-expanded={open}
        className="grid h-9 w-9 place-items-center rounded-md text-muted-foreground/60 hover:bg-foreground/5 hover:text-foreground"
        aria-label="キーボード操作"
        title="キーボード操作（?）"
      >
        <Keyboard className="h-4 w-4" />
      </button>
      {open && (
        <div className="sheet absolute right-0 top-11 z-40 w-max bg-card p-3 text-sm shadow-[0_12px_32px_rgb(0_0_0/0.18)]" role="dialog" aria-label="キーボード操作">
          <p className="mb-2 font-bold">キーボード操作</p>
          <dl className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-1.5">
            {SHORTCUTS.map(([keys, label]) => (
              <div key={label} className="contents">
                <dt className="flex gap-1">
                  {keys.map((k) => (
                    <kbd key={k} className="min-w-6 rounded border border-b-2 bg-background px-1.5 text-center font-sans text-xs">
                      {k}
                    </kbd>
                  ))}
                </dt>
                <dd className="whitespace-nowrap text-muted-foreground">{label}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-xs text-muted-foreground">入力中は効きません</p>
        </div>
      )}
    </div>
  );
}
