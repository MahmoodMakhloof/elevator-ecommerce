import * as React from "react";
import { cn } from "@/lib/utils";

/** Thumb-reach primary actions on phones; hidden from md up (pages show inline actions there). */
export function StickyActionBar({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <>
      <div className="h-20 md:hidden" aria-hidden />
      <div className={cn("fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur md:hidden", className)}>
        <div className="flex gap-2 [&>*]:flex-1">{children}</div>
      </div>
    </>
  );
}
