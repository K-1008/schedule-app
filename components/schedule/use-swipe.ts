"use client";

import { useEffect, useRef } from "react";

// スマホの横スワイプで前後へ移る（今日・月の表示）。
// 指に合わせて少しだけ動かし、離したときに十分横へ動いていれば onSwipe を呼ぶ。
// 縦スクロール・ピンチは邪魔しない（touch-action: pan-y pinch-zoom と合わせて使う）。
const MIN_DX = 60; // これ以上横へ動けば移る
const EDGE = 24; // 画面の端から始めた動き（ブラウザの「戻る」）は無視する

export function useSwipe<T extends HTMLElement>(enabled: boolean, onSwipe: (dir: 1 | -1) => void) {
  const ref = useRef<T>(null);
  const onSwipeRef = useRef(onSwipe);
  useEffect(() => {
    onSwipeRef.current = onSwipe;
  });

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let start: { x: number; y: number } | null = null;
    let horizontal: boolean | null = null; // 横の動きと決まったか（最初の数pxで決める）
    let dx = 0;

    const reset = () => {
      el.style.transition = "transform 0.2s ease-out";
      el.style.transform = "";
      start = null;
      horizontal = null;
      dx = 0;
    };
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (e.touches.length !== 1 || t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) {
        start = null;
        return;
      }
      start = { x: t.clientX, y: t.clientY };
      horizontal = null;
      dx = 0;
      el.style.transition = "";
    };
    const onMove = (e: TouchEvent) => {
      if (!start) return;
      if (e.touches.length !== 1) return reset();
      const t = e.touches[0];
      const x = t.clientX - start.x;
      const y = t.clientY - start.y;
      if (horizontal === null) {
        if (Math.abs(x) < 8 && Math.abs(y) < 8) return;
        horizontal = Math.abs(x) > Math.abs(y) * 1.5;
        if (!horizontal) {
          start = null;
          return;
        }
      }
      dx = x;
      el.style.transform = `translateX(${x * 0.35}px)`;
    };
    const onEnd = () => {
      if (!start) return;
      const moved = horizontal ? dx : 0;
      reset();
      // 左へ動かす＝次、右へ動かす＝前
      if (Math.abs(moved) >= MIN_DX) onSwipeRef.current(moved < 0 ? 1 : -1);
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", reset);
    return () => {
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", reset);
      el.style.transform = "";
      el.style.transition = "";
    };
  }, [enabled]);

  return ref;
}
