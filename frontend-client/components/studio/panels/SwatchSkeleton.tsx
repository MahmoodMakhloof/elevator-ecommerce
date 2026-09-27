"use client";

/** Placeholder tiles while the catalog loads. */
export function SwatchSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div aria-busy="true" className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-2">
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="flex flex-col gap-1.5 p-1">
          <span className="aspect-[4/3] animate-pulse rounded-md bg-muted" />
          <span className="h-3 w-2/3 animate-pulse rounded bg-muted" />
        </span>
      ))}
    </div>
  );
}
