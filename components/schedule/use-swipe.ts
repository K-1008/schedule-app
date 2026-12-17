"use client";

import { useEffect, useRef } from "react";

// スマホの横スワイプで前後へ移る（今日・月の表示）。
// 指についてスライドし、離したときに十分横へ動いていれば今の画面を送り出して onSwipe を呼び、新しい画面を反対側から滑り込ませる。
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

    let alive = true; // 片付けた後に残りのタイマーが動かないように
    let busy = false; // 切り替えのアニメーション中
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const set = (x: number, opacity: number, ms: number, ease = "ease-out") => {
      el.style.transition = ms ? `transform ${ms}ms ${ease}, opacity ${ms}ms ${ease}` : "";
      el.style.transform = x ? `translateX(${x}px)` : "";
      el.style.opacity = opacity === 1 ? "" : String(opacity);
    };
    const reset = () => {
      set(0, 1, 200);
      start = null;
      horizontal = null;
      dx = 0;
    };
    // 今の画面を指の向きへ送り出し、中身を替えて反対側から滑り込ませる
    const slide = (dir: 1 | -1) => {
      start = null;
      horizontal = null;
      dx = 0;
      if (reduce) {
        set(0, 1, 0);
        onSwipeRef.current(dir);
        return;
      }
      busy = true;
      const w = el.offsetWidth;
      set(-dir * w, 0, 160, "ease-in");
      window.setTimeout(() => {
        if (!alive) return;
        onSwipeRef.current(dir);
        // 描き替えを待ってから反対側に置き、滑り込ませる
        requestAnimationFrame(() => {
          if (!alive) return;
          set(dir * w * 0.6, 0, 0);
          requestAnimationFrame(() => {
            if (!alive) return;
            set(0, 1, 200);
            window.setTimeout(() => {
              if (!alive) return;
              busy = false;
              set(0, 1, 0);
            }, 220);
          });
        });
      }, 160);
    };
    const onStart = (e: TouchEvent) => {
      const t = e.touches[0];
      if (busy || e.touches.length !== 1 || t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) {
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
      // 指にそのままついて動き、離れるほど少し薄くする
      set(x, 1 - Math.min(Math.abs(x) / el.offsetWidth, 1) * 0.5, 0);
    };
    const onEnd = () => {
      if (!start) return;
      const moved = horizontal ? dx : 0;
      // 左へ動かす＝次、右へ動かす＝前
      if (Math.abs(moved) >= MIN_DX) slide(moved < 0 ? 1 : -1);
      else reset();
    };

    el.addEventListener("touchstart", onStart, { passive: true });
    el.addEventListener("touchmove", onMove, { passive: true });
    el.addEventListener("touchend", onEnd);
    el.addEventListener("touchcancel", reset);
    return () => {
      alive = false;
      el.removeEventListener("touchstart", onStart);
      el.removeEventListener("touchmove", onMove);
      el.removeEventListener("touchend", onEnd);
      el.removeEventListener("touchcancel", reset);
      el.style.transform = "";
      el.style.transition = "";
      el.style.opacity = "";
    };
  }, [enabled]);

  return ref;
}
