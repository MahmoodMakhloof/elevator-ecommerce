import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

/**
 * Loading skeletons (docs/DESIGN_PREMIUM.md rule 12: the shape of the content
 * shows at once — never a spinner in the middle of the screen).
 */

/** Shared loading skeleton for list pages (header + row cards). */
export function ListPageSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div role="status" aria-busy="true" className="space-y-6">
      <div className="space-y-3 pb-6">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <RowsSkeleton rows={rows} />
    </div>
  );
}

/** Row cards only, for a list whose header is already on screen. */
export function RowsSkeleton({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div role="status" aria-busy="true" className={cn("grid grid-cols-1 gap-3", className)}>
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="flex items-center gap-3 rounded-lg bg-card p-4 shadow-1">
          <Skeleton className="size-12 shrink-0 rounded-sm" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3 w-1/3" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** A detail screen: title, a hero card and two section cards. */
export function DetailPageSkeleton({ className }: { className?: string }) {
  return (
    <div role="status" aria-busy="true" className={cn("mx-auto max-w-3xl space-y-6 px-4 py-8", className)}>
      <div className="space-y-3">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-1/3" />
      </div>
      <Skeleton className="h-40 rounded-xl" />
      <div className="space-y-3 rounded-lg bg-card p-4 shadow-1">
        <Skeleton className="h-4 w-1/2" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-4 w-2/5" />
      </div>
      <div className="space-y-3 rounded-lg bg-card p-4 shadow-1">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </div>
  );
}
