import { Skeleton } from "@/components/ui/skeleton";

/** Shared loading skeleton for list pages (header + row cards). */
export function ListPageSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-8">
      <div className="space-y-3 border-b border-border pb-6">
        <Skeleton className="h-5 w-24 rounded-full" />
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <div className="grid grid-cols-1 gap-4">
        {Array.from({ length: rows }).map((_, idx) => (
          <Skeleton key={idx} className="h-24 rounded-md" />
        ))}
      </div>
    </div>
  );
}
