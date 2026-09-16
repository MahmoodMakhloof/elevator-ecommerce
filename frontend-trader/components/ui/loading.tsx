import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

/** Inline spinner for buttons. For page/section loading use <LoadingState>. */
export function ButtonLoading({ className }: { className?: string }) {
  return <Loader2 aria-hidden="true" className={cn("size-4 animate-spin", className)} />;
}
