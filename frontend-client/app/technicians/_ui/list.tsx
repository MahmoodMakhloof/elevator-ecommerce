"use client";

/**
 * List states for the services pages (ق١٢): a skeleton shaped like the rows,
 * the error with retry, the calm empty block. Rows are shadow-1 cards.
 */
import type { ReactNode } from "react";
import { ErrorState, OfflineBanner, StateView } from "@/components/v2/StateView";

export const ROW = "focus-ring flex items-center gap-3 rounded-lg bg-card p-4 shadow-1 transition-shadow duration-200 hover:shadow-2";

export function RowsSkeleton({ rows = 4, height = "h-[88px]" }: { rows?: number; height?: string }) {
  return (
    <div aria-busy className="flex flex-col gap-3">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className={`skeleton rounded-lg ${height}`} />
      ))}
    </div>
  );
}

/** Loading → skeleton, failed → error with retry, empty → the empty block; else the rows. */
export function ListState({
  loading,
  error,
  onRetry,
  empty,
  emptyIcon,
  emptyTitle,
  emptyBody,
  emptyAction,
  children,
}: {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  empty: boolean;
  emptyIcon: ReactNode;
  emptyTitle: ReactNode;
  emptyBody?: ReactNode;
  emptyAction?: ReactNode;
  children: ReactNode;
}) {
  return (
    <>
      <OfflineBanner />
      {error && loading ? (
        <ErrorState message={error} onRetry={onRetry} />
      ) : loading ? (
        <RowsSkeleton />
      ) : empty ? (
        <StateView icon={emptyIcon} title={emptyTitle} body={emptyBody} action={emptyAction} className="rounded-lg bg-card shadow-1" />
      ) : (
        children
      )}
    </>
  );
}
