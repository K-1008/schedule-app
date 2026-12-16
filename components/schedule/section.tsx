"use client";

import { Check, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { cssVar } from "@/lib/colors";
import type { Category } from "@/lib/types";

/** 区分の色を少し文字色寄りにした見出し色（明るい色でも読めるように） */
export function headingColor(category: Category): string {
  return `color-mix(in srgb, ${cssVar(category)} 70%, hsl(var(--foreground)))`;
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
}) {
  const color = cssVar(category);
  return (
    <section
      className={cn(
        "flex min-h-[12rem] flex-col overflow-hidden rounded-lg border border-l-4 bg-card",
        className,
      )}
      style={{ borderLeftColor: color }}
      aria-label={title}
    >
      <header
        className="flex items-center gap-2 px-3 py-2"
        style={{ background: `color-mix(in srgb, ${color} 12%, transparent)` }}
      >
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />
        <h2 className="font-semibold" style={{ color: headingColor(category) }}>
          {title}
        </h2>
        <span className="text-xs text-muted-foreground">{count}件</span>
        <button
          type="button"
          onClick={onAdd}
          className="ml-auto inline-flex h-9 items-center gap-1 rounded-md px-2 text-sm hover:bg-foreground/5"
          aria-label={`${title}を追加`}
        >
          <Plus className="h-4 w-4" />
          追加
        </button>
      </header>
      {isEmpty ? (
        <p className="px-3 py-6 text-center text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="divide-y">{children}</ul>
      )}
      {doneCount > 0 && (
        <details className="mt-auto border-t text-sm">
          <summary className="cursor-pointer select-none px-3 py-2 text-muted-foreground hover:bg-foreground/5">
            完了済み（{doneCount}）
          </summary>
          <ul className="divide-y">{done}</ul>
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
      className="-m-2 shrink-0 p-2"
    >
      <span
        className="grid h-5 w-5 place-items-center rounded-full border-2 transition-colors"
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
}: {
  leaving?: boolean;
  check?: React.ReactNode;
  title: string;
  sub?: React.ReactNode;
  subClassName?: string;
  done?: boolean;
  onEdit: () => void;
  accent?: string;
}) {
  return (
    <li
      className={cn(
        "flex items-start gap-3 px-3 py-2.5 transition-all duration-300",
        leaving && "pointer-events-none -translate-x-2 opacity-0",
      )}
      style={accent ? { boxShadow: `inset 3px 0 0 ${accent}` } : undefined}
    >
      {check}
      <button type="button" onClick={onEdit} className="min-w-0 flex-1 text-left">
        <div className={cn("break-words text-sm", done && "text-muted-foreground line-through")}>
          {title}
        </div>
        {sub && <div className={cn("mt-0.5 text-xs text-muted-foreground", subClassName)}>{sub}</div>}
      </button>
    </li>
  );
}
