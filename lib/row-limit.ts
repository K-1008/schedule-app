"use client";

import { useSyncExternalStore } from "react";

/**
 * 今日の表示で、1つの区分に最初から出す件数。端末ごとに localStorage に残す
 * （スマホは少なめ、PCは多め、のように端末で変えられるように）。
 * 超えた分は区分の下の「すべて表示」で開く。0 は「すべて出す」。
 */
export const ROW_LIMIT_KEY = "day-row-limit";
export const ROW_LIMIT_CHOICES = [
  { value: 5, label: "5件" },
  { value: 10, label: "10件" },
  { value: 0, label: "すべて" },
] as const;
export const DEFAULT_ROW_LIMIT = 5;

const listeners = new Set<() => void>();

function read(): number {
  const raw = window.localStorage.getItem(ROW_LIMIT_KEY);
  const n = raw === null ? DEFAULT_ROW_LIMIT : Number(raw);
  return ROW_LIMIT_CHOICES.some((c) => c.value === n) ? n : DEFAULT_ROW_LIMIT;
}

function subscribe(fn: () => void) {
  listeners.add(fn);
  // ほかのタブで変えたときも合わせる
  const onStorage = (e: StorageEvent) => e.key === ROW_LIMIT_KEY && fn();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", onStorage);
  };
}

export function useRowLimit(): number {
  // サーバーでは端末の値が分からないので既定値で描く
  return useSyncExternalStore(subscribe, read, () => DEFAULT_ROW_LIMIT);
}

export function saveRowLimit(value: number) {
  window.localStorage.setItem(ROW_LIMIT_KEY, String(value));
  listeners.forEach((fn) => fn());
}
