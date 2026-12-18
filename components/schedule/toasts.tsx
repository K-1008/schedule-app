"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

export const UNDO_SECONDS = 7;

export type Toast = { id: number; message: string; undo?: () => void };

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: (id: number) => void }) {
  useEffect(() => {
    const t = setTimeout(() => onDismiss(toast.id), UNDO_SECONDS * 1000);
    return () => clearTimeout(t);
  }, [toast.id, onDismiss]);

  return (
    <div className="pointer-events-auto relative flex items-center gap-3 overflow-hidden rounded-lg bg-foreground py-2.5 pl-4 pr-2 text-sm text-background shadow-lg">
      <span className="min-w-0 flex-1 truncate">{toast.message}</span>
      {toast.undo && (
        <button
          type="button"
          onClick={() => {
            toast.undo?.();
            onDismiss(toast.id);
          }}
          className="h-11 shrink-0 rounded-md px-3 font-semibold md:h-9 underline-offset-2 hover:underline"
        >
          元に戻す
        </button>
      )}
      <button type="button" onClick={() => onDismiss(toast.id)} className="grid h-11 w-11 shrink-0 place-items-center rounded-md opacity-70 hover:opacity-100 md:h-9 md:w-9" aria-label="閉じる">
        <X className="h-4 w-4" />
      </button>
      {/* 残り時間のバー */}
      <span
        className="absolute bottom-0 left-0 h-0.5 bg-background/60"
        style={{ animation: `toast-countdown ${UNDO_SECONDS}s linear forwards` }}
      />
    </div>
  );
}

export function Toasts({ toasts, onDismiss }: { toasts: Toast[]; onDismiss: (id: number) => void }) {
  return (
    <div
      className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+9rem)] z-40 mx-auto flex w-full max-w-md flex-col gap-2 px-3 md:bottom-6"
      aria-live="polite"
    >
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
