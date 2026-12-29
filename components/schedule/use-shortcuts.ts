"use client";

import { useEffect, useRef, useState } from "react";

/**
 * PCのキーボード操作。keys は「キー → すること」（文字キーは小文字で書く。大文字で押しても効く）。
 * 「?」で一覧（keyboard-help.tsx）を開閉する。開閉の状態を返す。
 *
 * 文字を打っている・Ctrl などと一緒・編集画面や確認が開いているときは何もしない。
 * keys は毎回作り直してよい（最新のものを ref で持つので、登録し直さない）。
 */
export function useShortcuts(keys: Record<string, () => void>) {
  const [helpOpen, setHelpOpen] = useState(false);
  const latest = useRef(keys);
  useEffect(() => {
    latest.current = keys;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return;
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || t.closest("input, textarea, select"))) return;
      if (document.querySelector('[aria-modal="true"], dialog[open]')) return;
      if (e.key === "?") {
        e.preventDefault();
        setHelpOpen((o) => !o);
        return;
      }
      const action = latest.current[e.key.length === 1 ? e.key.toLowerCase() : e.key];
      if (!action) return;
      e.preventDefault();
      setHelpOpen(false);
      action();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return [helpOpen, setHelpOpen] as const;
}
