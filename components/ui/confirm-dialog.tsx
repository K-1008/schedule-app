"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";

/**
 * ブラウザの confirm() の代わりの確認ダイアログ。
 * confirm() は見た目をアプリに合わせられず、スマホでは画面の上に小さく出て読みにくいため。
 *
 *   const [confirm, dialog] = useConfirm();
 *   if (!(await confirm({ title: "削除しますか?", confirmLabel: "削除する", danger: true }))) return;
 *   ...
 *   return <>{...}{dialog}</>;
 */
export interface ConfirmOptions {
  title: string;
  /** 補足。改行はそのまま表示する */
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** 消すなど取り返しのつかない操作。実行ボタンを赤にする */
  danger?: boolean;
}

export function useConfirm(): [(opts: ConfirmOptions) => Promise<boolean>, ReactNode] {
  const [request, setRequest] = useState<{ opts: ConfirmOptions; resolve: (ok: boolean) => void } | null>(null);

  const confirm = useCallback(
    (opts: ConfirmOptions) => new Promise<boolean>((resolve) => setRequest({ opts, resolve })),
    [],
  );

  const dialog = request ? (
    <ConfirmDialog
      {...request.opts}
      onClose={(ok) => {
        request.resolve(ok);
        setRequest(null);
      }}
    />
  ) : null;

  return [confirm, dialog];
}

function ConfirmDialog({
  title,
  message,
  confirmLabel = "OK",
  cancelLabel = "やめる",
  danger = false,
  onClose,
}: ConfirmOptions & { onClose: (ok: boolean) => void }) {
  const ref = useRef<HTMLDialogElement>(null);

  // showModal で開くと、背景を操作できなくなり、Esc で閉じられ、フォーカスも中に閉じ込められる
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="confirm-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose(false);
      }}
      // 外側(暗い所)を押したらやめる。中身は内側の div が受けるので、ここに来るのは外側だけ
      onClick={(e) => e.target === ref.current && onClose(false)}
      // 開いている画面が持つ Esc の処理(閉じるなど)まで動かないようにする
      onKeyDown={(e) => e.key === "Escape" && e.stopPropagation()}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/40 dark:backdrop:bg-black/60"
    >
      <div className="p-5">
        <p id="confirm-title" className="font-bold">
          {title}
        </p>
        {message && (
          <p className="mt-2 whitespace-pre-line text-sm text-muted-foreground">{message}</p>
        )}
        <div className="mt-5 flex justify-end gap-2">
          {/* 誤って実行しないよう、最初は「やめる」にフォーカスを置く */}
          <button
            type="button"
            autoFocus
            onClick={() => onClose(false)}
            className="h-11 rounded-md border px-4 text-sm hover:bg-foreground/5 md:h-9"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={() => onClose(true)}
            className={`h-11 rounded-md px-4 text-sm font-medium md:h-9 ${
              danger
                ? "bg-red-600 text-white hover:bg-red-700"
                : "bg-foreground text-background hover:opacity-90"
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
