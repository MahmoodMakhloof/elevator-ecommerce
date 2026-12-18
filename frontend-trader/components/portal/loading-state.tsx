"use client";

import * as React from "react";

import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n";
import { cn } from "@/lib/utils";

export type LoadingVariant = "list" | "table" | "detail" | "cards" | "page" | "form";

export interface LoadingStateProps {
  /**
   * list   — stacked rows (mobile-friendly lists)
   * table  — header + rows inside a card
   * detail — header block + two-column info sections
   * cards  — grid of stat/summary cards
   * page   — page header + cards + table (whole-page first load)
   * form   — page header + one card of labelled fields + a submit button
   */
  variant?: LoadingVariant;
  /** Rows (list/table) or cards (cards). */
  count?: number;
  className?: string;
}

/** Skeletons shaped like the final layout. Prefer over spinners. */
export function LoadingState({ variant = "list", count, className }: LoadingStateProps) {
  const { t } = useI18n();
  return (
    <div role="status" aria-busy="true" className={cn("w-full", className)}>
      <span className="sr-only">{t.ui.loading}</span>
      {variant === "list" && <ListSkeleton count={count ?? 5} />}
      {variant === "table" && <TableSkeleton count={count ?? 6} />}
      {variant === "cards" && <CardsSkeleton count={count ?? 4} />}
      {variant === "detail" && <DetailSkeleton />}
      {variant === "form" && <FormSkeleton />}
      {variant === "page" && (
        <div className="flex flex-col gap-6">
          <HeaderSkeleton />
          <CardsSkeleton count={count ?? 4} />
          <TableSkeleton count={5} />
        </div>
      )}
    </div>
  );
}

function HeaderSkeleton() {
  return (
    <div className="flex flex-col gap-2">
      <Skeleton className="h-8 w-48" />
      <Skeleton className="h-4 w-72 max-w-full" />
    </div>
  );
}

function ListSkeleton({ count }: { count: number }) {
  return (
    <div className="flex flex-col gap-3">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 rounded-md border border-border bg-card p-4">
          <Skeleton className="size-10 shrink-0 rounded" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-3 w-3/5" />
          </div>
          <Skeleton className="h-6 w-16 rounded-full" />
        </div>
      ))}
    </div>
  );
}

function TableSkeleton({ count }: { count: number }) {
  return (
    <div className="overflow-hidden rounded-md border border-border bg-card">
      <div className="flex gap-4 border-b border-border bg-surface px-4 py-3">
        {[30, 20, 15, 15].map((w, i) => (
          <Skeleton key={i} className="h-3" style={{ width: `${w}%` }} />
        ))}
      </div>
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 border-b border-border px-4 py-4 last:border-0">
          <Skeleton className="h-4 w-[30%]" />
          <Skeleton className="h-4 w-[20%]" />
          <Skeleton className="h-4 w-[15%]" />
          <Skeleton className="h-5 w-[15%] rounded-full" />
        </div>
      ))}
    </div>
  );
}

function CardsSkeleton({ count }: { count: number }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex flex-col gap-3 rounded-md border border-border bg-card p-5">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-7 w-32" />
          <Skeleton className="h-3 w-20" />
        </div>
      ))}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <HeaderSkeleton />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          {[0, 1].map((s) => (
            <div key={s} className="flex flex-col gap-4 rounded-md border border-border bg-card p-5">
              <Skeleton className="h-5 w-40" />
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="flex justify-between gap-4">
                  <Skeleton className="h-4 w-1/4" />
                  <Skeleton className="h-4 w-1/3" />
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-3 rounded-md border border-border bg-card p-5">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </div>
      </div>
    </div>
  );
}

function FormSkeleton() {
  return (
    <div className="flex flex-col gap-6">
      <HeaderSkeleton />
      <div className="flex flex-col gap-5 rounded-md border border-border bg-card p-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex flex-col gap-2">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-11 w-full" />
          </div>
        ))}
        <Skeleton className="h-11 w-full sm:w-40" />
      </div>
    </div>
  );
}
