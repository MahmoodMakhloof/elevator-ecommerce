import { CardGridSkeleton } from "@/components/ui/card-grid-skeleton";
import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors the blog hub: compact hero, chip row, article grid. */
export default function BlogLoading() {
  return (
    <>
      <div className="border-b border-border bg-surface">
        <div className="container space-y-3 px-4 py-8 sm:px-6 md:py-12 lg:px-8">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-48" />
          <Skeleton className="h-5 w-full max-w-md" />
        </div>
      </div>
      <div className="container px-4 pb-14 pt-6 sm:px-6 md:pb-24 md:pt-10 lg:px-8">
        <div className="mb-8 flex gap-2 overflow-hidden">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-11 w-24 shrink-0 rounded-full" />
          ))}
        </div>
        <CardGridSkeleton count={6} className="grid-cols-1 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-3" />
      </div>
    </>
  );
}
