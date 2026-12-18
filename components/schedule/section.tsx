"use client";

import { Children, useState } from "react";
import { Check, ChevronDown, ChevronUp, Plus } from "lucide-react";
import { useRowLimit } from "@/lib/row-limit";
import { cn } from "@/lib/utils";
import { cssVar } from "@/lib/colors";
import type { Category } from "@/lib/types";

/** 付箋の中の補足を並べる（区切り記号を使わず、すき間で分ける） */
export function Meta({ parts }: { parts: React.ReactNode[] }) {
  const shown = parts.filter((p) => p !== null && p !== undefined && p !== false && p !== "");
  if (shown.length === 0) return null;
  return (
    <span className="flex flex-wrap gap-x-3">
      {shown.map((p, i) => (
        <span key={i}>{p}</span>
      ))}
    </span>
  );
}

export function Section({
  category,
  title,
  count,
  onAdd,
  className,
  children,
  emptyText = "まだありません",
  isEmpty,
  done,
  doneCount = 0,
  limitRows = true,
  compact = false,
  headerExtra,
}: {
  category: Category;
  title: string;
  count: number;
  onAdd: () => void;
  className?: string;
  children: React.ReactNode;
  emptyText?: string;
  isEmpty: boolean;
  done?: React.ReactNode;
  doneCount?: number;
  /** 件数が多いとき途中で畳むか（いつかやるの一覧は畳まない） */
  limitRows?: boolean;
  /** 列が狭いとき（PCの4列）。見出しが途中で折り返さないよう「追加」を「＋」だけにする */
  compact?: boolean;
  /** 見出しの行の右端に置くもの（いつかやるの「折りたたむ」） */
  headerExtra?: React.ReactNode;
}) {
  // 件数が多いときは最初の数件だけ出し、残りは「すべて表示」で開く（件数は設定画面で端末ごとに選ぶ）
  const limit = useRowLimit();
  const [expanded, setExpanded] = useState(false);
  const rows = Children.toArray(children);
  const hidden = limitRows && limit > 0 && !expanded ? Math.max(0, rows.length - limit) : 0;
  const shown = hidden > 0 ? rows.slice(0, limit) : rows;
  return (
    <section
      className={cn("sheet flex min-h-[12rem] flex-col", className)}
      style={{ "--note-color": cssVar(category) } as React.CSSProperties}
      aria-label={title}
    >
      <header className="flex items-baseline gap-2 px-4 pb-1 pt-3">
        <h2 className="sheet-title whitespace-nowrap text-[1.05rem] font-bold">{title}</h2>
        <span className="text-sm tabular-nums text-muted-foreground">{count}</span>
        <button
          type="button"
          onClick={onAdd}
          className="-my-2 ml-auto inline-flex h-11 shrink-0 items-center gap-1 whitespace-nowrap rounded px-2 text-sm font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground md:-my-1 md:h-9"
          aria-label={`${title}を追加`}
          title={compact ? "追加" : undefined}
        >
          <Plus className="h-4 w-4" />
          {!compact && "追加"}
        </button>
        {headerExtra}
      </header>
      {isEmpty ? (
        <p className="px-4 py-6 text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <>
          <ul className="note-rule px-1">{shown}</ul>
          {(hidden > 0 || (limitRows && expanded && limit > 0 && rows.length > limit)) && (
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              aria-expanded={expanded}
              className="mx-1 flex h-11 items-center justify-center gap-1 rounded text-sm font-medium text-muted-foreground hover:bg-foreground/5 hover:text-foreground md:h-9"
            >
              {expanded ? (
                <>
                  <ChevronUp className="h-4 w-4" />
                  少なく表示
                </>
              ) : (
                <>
                  <ChevronDown className="h-4 w-4" />
                  すべて表示（あと{hidden}件）
                </>
              )}
            </button>
          )}
        </>
      )}
      {doneCount > 0 && (
        <details className="mt-auto px-1 pb-1 text-sm">
          <summary className="cursor-pointer select-none rounded px-3 py-3 text-muted-foreground hover:bg-foreground/5 md:py-2">
            完了済み（{doneCount}）
          </summary>
          <ul className="note-rule">{done}</ul>
        </details>
      )}
    </section>
  );
}

export function CheckCircle({
  checked,
  color,
  onClick,
  label,
}: {
  checked: boolean;
  color: string;
  onClick: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={onClick}
      className="-m-3 shrink-0 p-3 md:-m-2 md:p-2"
    >
      <span
        className="grid h-5 w-5 place-items-center rounded-[4px] border-2 bg-[var(--note-base)] transition-colors"
        style={{ borderColor: color, background: checked ? color : undefined }}
      >
        {checked && <Check className="h-3 w-3 text-white" strokeWidth={3} />}
      </span>
    </button>
  );
}

export function ItemRow({
  leaving,
  check,
  title,
  sub,
  subClassName,
  done,
  onEdit,
  accent,
  action,
}: {
  leaving?: boolean;
  check?: React.ReactNode;
  title: string;
  sub?: React.ReactNode;
  subClassName?: string;
  done?: boolean;
  onEdit: () => void;
  accent?: string;
  /** 行の右端に置くボタン（PCはマウスを乗せたときだけ見える） */
  action?: React.ReactNode;
}) {
  return (
    <li
      className={cn(
        "group flex items-start gap-3 px-3 py-2.5 transition-[opacity,transform] duration-300",
        leaving && "pointer-events-none -translate-x-2 opacity-0",
      )}
      style={accent ? { boxShadow: `inset 3px 0 0 ${accent}` } : undefined}
    >
      {check}
      <button type="button" onClick={onEdit} className="-my-1 min-w-0 flex-1 py-1 text-left">
        <div className={cn("break-words text-sm", done && "text-muted-foreground line-through")}>
          {title}
        </div>
        {sub && <div className={cn("mt-0.5 text-xs text-muted-foreground", subClassName)}>{sub}</div>}
      </button>
      {action}
    </li>
  );
}
