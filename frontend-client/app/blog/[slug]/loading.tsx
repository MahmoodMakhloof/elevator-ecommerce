import { Skeleton } from "@/components/ui/skeleton";

/** Mirrors the blog article: back link, 68ch title block, cover, then text lines. */
export default function BlogPostLoading() {
  return (
    <div className="container px-4 pb-14 pt-4 sm:px-6 md:pb-20 md:pt-6 lg:px-8" aria-busy="true">
      <div className="mx-auto max-w-[68ch] space-y-4">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-6 w-20 rounded-full" />
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-4 w-40" />
      </div>
      <Skeleton className="mx-auto mt-6 aspect-[16/9] w-full max-w-4xl rounded-lg md:mt-8" />
      <div className="mx-auto mt-8 max-w-[68ch] space-y-3 md:mt-10">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className={i % 4 === 3 ? "h-4 w-3/5" : "h-4 w-full"} />
        ))}
      </div>
    </div>
  );
}
