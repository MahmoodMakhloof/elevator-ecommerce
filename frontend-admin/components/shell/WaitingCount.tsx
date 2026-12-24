import { cn } from "@/lib/utils";

/** Small amber count of rows waiting for a decision; nothing when the queue is clear. */
export function WaitingCount({ count, className }: { count: number; className?: string }) {
  if (count <= 0) return null;
  return (
    <span className={cn("shrink-0 rounded-full bg-warning px-2 text-xs font-bold leading-5 text-warning-foreground numeric", className)}>
      {count > 99 ? "99+" : count}
      <span className="sr-only"> تنتظر إجراء</span>
    </span>
  );
}
